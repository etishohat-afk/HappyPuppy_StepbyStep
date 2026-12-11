'use strict';

// API TESTS: AI chat when the AI provider (OpenAI) fails or is not configured.
// `fetch` is replaced by a fake whose answer each test chooses, so nothing reaches the real API
// and nothing costs money. The rules: the user gets a clean error status, and a question that got
// no answer is NOT saved (otherwise the history would show questions without answers).
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, createClient, newUser, pool } = require('./helpers');

process.env.OPENAI_API_KEY = 'test-key'; // mock key; the real API is never called
const realFetch = global.fetch;
let providerResponse = () => new Response(JSON.stringify({ choices: [{ message: { content: 'Fake answer' } }] }), { status: 200 });
let providerCalls = 0;
global.fetch = async (url, options) => {
    if (String(url).startsWith('https://api.openai.com/')) {
        providerCalls += 1;
        return providerResponse();
    }
    return realFetch(url, options);
};

let server;
test.before(async () => { server = await startServer(); });
test.after(async () => { global.fetch = realFetch; await server.close(); });

async function consentedClient() {
    const user = newUser();
    const client = createClient(server.base);
    assert.equal((await client.post('/api/signup', user)).status, 201);
    assert.equal((await client.post('/api/ai/consent', {})).status, 201);
    const { rows } = await pool.query('SELECT user_id FROM public.users WHERE user_email = $1', [user.email]);
    return { client, userId: rows[0].user_id };
}

// Number of saved conversations and messages of one user.
async function savedCounts(userId) {
    const { rows } = await pool.query(
        `SELECT (SELECT count(*) FROM public.aiconversation WHERE aic_userid = $1)::integer AS conversations,
                (SELECT count(*) FROM public.aimessage m JOIN public.aiconversation c ON c.aic_id = m.aimsg_convid
                  WHERE c.aic_userid = $1)::integer AS messages`,
        [userId]);
    return rows[0];
}

// Each provider failure maps to its own status. After every failure the user has no saved rows.
test('ai chat: provider failures give clean error statuses and nothing is saved', async () => {
    const { client, userId } = await consentedClient();
    const cases = {
        'provider rate limit': { respond: () => new Response('{}', { status: 429 }), status: 503 },
        'provider rejects our key (401)': { respond: () => new Response('{}', { status: 401 }), status: 503 },
        'provider rejects our key (403)': { respond: () => new Response('{}', { status: 403 }), status: 503 },
        'provider error (500)': { respond: () => new Response('{}', { status: 500 }), status: 502 },
        'timeout': { respond: () => { throw new DOMException('timed out', 'TimeoutError'); }, status: 504 },
        'network failure': { respond: () => { throw new TypeError('fetch failed'); }, status: 502 },
        'answer is not JSON': { respond: () => new Response('not json', { status: 200 }), status: 502 },
        'answer is empty': { respond: () => new Response(JSON.stringify({ choices: [{ message: { content: ' ' } }] }), { status: 200 }), status: 502 },
    };
    for (const [label, { respond, status }] of Object.entries(cases)) {
        providerResponse = respond;
        const res = await client.post('/api/ai/chat', { message: 'Will this work?' });
        assert.equal(res.status, status, label);
        assert.equal(typeof res.json.error, 'string', `${label}: a message is returned`);
        assert.equal(res.json.answer, undefined, `${label}: no answer`);
        // The error text must never leak the provider details or our key.
        assert.doesNotMatch(res.text, /test-key|openai/i, label);
    }
    assert.deepEqual(await savedCounts(userId), { conversations: 0, messages: 0 });
});

// A failure in the middle of an existing conversation must leave that conversation as it was.
test('ai chat: a failed answer does not change an existing conversation', async () => {
    const { client, userId } = await consentedClient();
    providerResponse = () => new Response(JSON.stringify({ choices: [{ message: { content: 'First answer' } }] }), { status: 200 });
    const first = await client.post('/api/ai/chat', { message: 'First question' });
    assert.equal(first.status, 200);
    const id = first.json.conversationId;

    providerResponse = () => new Response('{}', { status: 500 });
    assert.equal((await client.post('/api/ai/chat', { message: 'Second question', conversationId: id })).status, 502);

    const reopened = (await client.get(`/api/ai/conversations/${id}`)).json;
    assert.deepEqual(reopened.messages.map((m) => m.content), ['First question', 'First answer']);
    assert.deepEqual(await savedCounts(userId), { conversations: 1, messages: 2 });
});

// No API key on the server: 503, and no request is made to the provider at all.
// (getAIReply reads the key on every call, so removing it inside the test is enough.)
test('ai chat: a server without an API key gives 503 and calls nobody', async () => {
    const { client, userId } = await consentedClient();
    const key = process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    const callsBefore = providerCalls;
    try {
        const res = await client.post('/api/ai/chat', { message: 'Hello?' });
        assert.equal(res.status, 503);
        assert.equal(providerCalls, callsBefore, 'the provider must not be called without a key');
    } finally {
        process.env.OPENAI_API_KEY = key;
    }
    assert.deepEqual(await savedCounts(userId), { conversations: 0, messages: 0 });
});
