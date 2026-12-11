'use strict';

// API TESTS: AI chat input rules (message and conversation id) and the consent check.
// This file is separate from ai-chat.test.js on purpose: the AI rate limit is 20 requests per IP
// and counts EVERY request to /api/ai/chat (even ones answered with 400/403/404), per test-file
// process. Keep this file under 20 chat requests in total (it uses 15), or it will get 429.
// `fetch` is replaced by a fake answer, so nothing reaches the real API and nothing costs money.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, createClient, newUser, pool } = require('./helpers');

process.env.OPENAI_API_KEY = 'test-key'; // mock key; the real API is never called
const realFetch = global.fetch;
const openAIRequests = [];
global.fetch = async (url, options) => {
    if (String(url).startsWith('https://api.openai.com/')) {
        openAIRequests.push(JSON.parse(options.body));
        return new Response(JSON.stringify({ choices: [{ message: { content: 'Fake answer' } }] }), { status: 200 });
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
    return { client, email: user.email };
}

// A conversation id must be a positive integer that fits the database column and belongs to the user.
// Anything else is "not found" (404) and must not start a conversation or reach the provider.
// null means "start a new conversation" and works. (7 chat requests)
test('ai chat: invalid conversation ids give 404 and call no provider', async () => {
    const { client } = await consentedClient();
    for (const conversationId of [0, -1, 1.5, 'abc', 2147483648, true]) {
        const res = await client.post('/api/ai/chat', { message: 'Hi', conversationId });
        assert.equal(res.status, 404, `conversationId ${JSON.stringify(conversationId)}`);
    }
    assert.equal(openAIRequests.length, 0);
    assert.deepEqual((await client.get('/api/ai/conversations')).json.conversations, []);

    assert.equal((await client.post('/api/ai/chat', { message: 'Hi', conversationId: null })).status, 200);
});

// The message must be a string; spaces around it are cut off before it is sent. (5 chat requests)
test('ai chat: only string messages are accepted and spaces are trimmed', async () => {
    const { client } = await consentedClient();
    for (const message of [42, ['hi'], null]) {
        assert.equal((await client.post('/api/ai/chat', { message })).status, 400, JSON.stringify(message));
    }
    assert.equal((await client.post('/api/ai/chat', '"just a string"')).status, 400);

    assert.equal((await client.post('/api/ai/chat', { message: '   padded question  \n' })).status, 200);
    assert.equal(openAIRequests.at(-1).messages.at(-1).content, 'padded question');
});

// The title in the list is the first question: line breaks and repeated spaces become one space and
// it is cut to 60 characters (the column is varchar(60), so a longer title would make the save fail).
// (1 chat request)
test('ai chat: a long first question becomes a clean title of at most 60 characters', async () => {
    const { client } = await consentedClient();
    const res = await client.post('/api/ai/chat', { message: `How   often\n\nshould I   feed ${'y'.repeat(100)}` });
    assert.equal(res.status, 200);
    const [conversation] = (await client.get('/api/ai/conversations')).json.conversations;
    assert.equal(conversation.title, `How often should I feed ${'y'.repeat(100)}`.slice(0, 60));
});

// Consent is checked before the conversation: continuing an old conversation is refused when the
// consent is missing. The user owns the conversation, so a 403 can only come from the consent check.
// (2 chat requests)
test('ai chat: continuing a conversation without consent gives 403', async () => {
    const { client, email } = await consentedClient();
    const id = (await client.post('/api/ai/chat', { message: 'Before withdrawing' })).json.conversationId;
    await pool.query(
        `UPDATE public.userconsent SET cns_granted = 0
          WHERE cns_type = 'ai_usage' AND cns_userid = (SELECT user_id FROM public.users WHERE user_email = $1)`,
        [email]);
    const callsBefore = openAIRequests.length;
    assert.equal((await client.post('/api/ai/chat', { message: 'After', conversationId: id })).status, 403);
    assert.equal(openAIRequests.length, callsBefore);
});
