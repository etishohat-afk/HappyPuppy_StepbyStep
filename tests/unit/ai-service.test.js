'use strict';

// UNIT TESTS for backend/aiService.js (the call to the AI provider, Google Gemini)
// -------------------------------------------------------------------------
// `global.fetch` is replaced by a fake in every test, so nothing here reaches the network, costs
// money, or needs a database or a real API key. What is checked: the request we send, and how each
// kind of provider failure is turned into an error code (the server maps those codes to HTTP statuses).
const test = require('node:test');
const assert = require('node:assert/strict');
const { getAIReply } = require('../../backend/aiService');

const realFetch = global.fetch;
const realKey = process.env.GEMINI_API_KEY;
const realModel = process.env.GEMINI_MODEL;

test.beforeEach(() => {
    process.env.GEMINI_API_KEY = 'test-key'; // mock key, never sent anywhere real
    delete process.env.GEMINI_MODEL;
});
test.afterEach(() => {
    global.fetch = realFetch;
    if (realKey === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = realKey;
    if (realModel === undefined) delete process.env.GEMINI_MODEL; else process.env.GEMINI_MODEL = realModel;
});

// Fake fetch that answers with a given status and JSON body, and remembers the call.
function stubFetch(status, body) {
    const calls = [];
    global.fetch = async (url, options) => {
        calls.push({ url, options });
        return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
    };
    return calls;
}
const okBody = (text) => ({ candidates: [{ content: { parts: [{ text }] } }] });
const rejectsWithCode = (code) => (err) => { assert.equal(err.code, code); return true; };

// Without a key we must fail before any network call (so a missing key never leaks a request).
test('aiService: a missing key gives AI_NOT_CONFIGURED and makes no request', async () => {
    delete process.env.GEMINI_API_KEY;
    const calls = stubFetch(200, okBody('x'));
    await assert.rejects(getAIReply([{ role: 'user', content: 'hi' }]), rejectsWithCode('AI_NOT_CONFIGURED'));
    assert.equal(calls.length, 0);
});

// The request: right URL, bearer key, the system prompt first, our messages after it, a small
// output limit (keeps cost low), the default model, and the answer returned without spaces around it.
test('aiService: sends the expected request and returns the trimmed answer', async () => {
    const calls = stubFetch(200, okBody('  Hello there \n'));
    const messages = [{ role: 'user', content: 'Q1' }, { role: 'assistant', content: 'A1' }, { role: 'user', content: 'Q2' }];
    const answer = await getAIReply(messages);
    assert.equal(answer, 'Hello there');

    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent');
    assert.equal(calls[0].options.method, 'POST');
    assert.equal(calls[0].options.headers['x-goog-api-key'], 'test-key');
    const sent = JSON.parse(calls[0].options.body);
    assert.equal(sent.generationConfig.maxOutputTokens, 400);
    assert.ok(sent.systemInstruction.parts[0].text.length > 0);
    // Gemini names the assistant role "model".
    assert.deepEqual(sent.contents, [
        { role: 'user', parts: [{ text: 'Q1' }] },
        { role: 'model', parts: [{ text: 'A1' }] },
        { role: 'user', parts: [{ text: 'Q2' }] },
    ]);
});

test('aiService: GEMINI_MODEL overrides the default model', async () => {
    process.env.GEMINI_MODEL = 'mock-model';
    const calls = stubFetch(200, okBody('ok'));
    await getAIReply([{ role: 'user', content: 'hi' }]);
    assert.match(calls[0].url, /\/models\/mock-model:generateContent$/);
});

// Each failing status must give its own code. The server turns 429 and auth errors into 503 and the
// rest into 502, so a wrong code here changes what the user sees.
test('aiService: provider error statuses map to error codes', async () => {
    const expected = {
        429: 'AI_PROVIDER_RATE_LIMIT',
        401: 'AI_AUTH_ERROR',
        403: 'AI_AUTH_ERROR',
        400: 'AI_PROVIDER_ERROR',
        500: 'AI_PROVIDER_ERROR',
        503: 'AI_PROVIDER_ERROR',
    };
    for (const [status, code] of Object.entries(expected)) {
        stubFetch(Number(status), { error: 'mock' });
        await assert.rejects(getAIReply([{ role: 'user', content: 'hi' }]), rejectsWithCode(code), `status ${status}`);
    }
});

// fetch itself fails (no answer within the time limit, or no connection at all).
test('aiService: timeout gives AI_TIMEOUT, other network failures give AI_CONNECTION_ERROR', async () => {
    global.fetch = async () => { throw new DOMException('timed out', 'TimeoutError'); };
    await assert.rejects(getAIReply([{ role: 'user', content: 'hi' }]), rejectsWithCode('AI_TIMEOUT'));

    global.fetch = async () => { throw new TypeError('fetch failed'); };
    await assert.rejects(getAIReply([{ role: 'user', content: 'hi' }]), rejectsWithCode('AI_CONNECTION_ERROR'));
});

// A 200 answer that we cannot use must not be shown to the user as an empty reply.
test('aiService: unusable 200 answers give AI_INVALID_RESPONSE', async () => {
    const bad = {
        'not JSON': 'this is not json',
        'no candidates': {},
        'empty candidates': { candidates: [] },
        'blocked, no content': { candidates: [{ finishReason: 'SAFETY' }] },
        'empty text': okBody(''),
        'only spaces': okBody('   \n '),
        'text is not a string': okBody(42),
    };
    for (const [label, body] of Object.entries(bad)) {
        stubFetch(200, body);
        await assert.rejects(getAIReply([{ role: 'user', content: 'hi' }]), rejectsWithCode('AI_INVALID_RESPONSE'), label);
    }
});

// Gemini may split one answer into several parts; they are joined in order.
test('aiService: joins multiple text parts of the answer', async () => {
    stubFetch(200, { candidates: [{ content: { parts: [{ text: 'Hello ' }, { text: 'world' }] } }] });
    assert.equal(await getAIReply([{ role: 'user', content: 'hi' }]), 'Hello world');
});
