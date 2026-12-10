'use strict';

// API TESTS: AI chat. The consent is saved in userconsent (asked once), and conversations are
// saved per user so they can be opened again. OpenAI is replaced by a fake answer, so the tests
// cost nothing and need no API key.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, createClient, newUser, pool } = require('./helpers');

process.env.OPENAI_API_KEY = 'test-key';
const realFetch = global.fetch;
const openAIRequests = [];
global.fetch = async (url, options) => {
    if (String(url).startsWith('https://api.openai.com/')) {
        openAIRequests.push(JSON.parse(options.body));
        return new Response(JSON.stringify({ choices: [{ message: { content: 'Fake answer' } }] }), {
            status: 200, headers: { 'content-type': 'application/json' },
        });
    }
    return realFetch(url, options);
};

let server;
test.before(async () => { server = await startServer(); });
test.after(async () => { global.fetch = realFetch; await server.close(); });

// A new signed-in user who has already given the AI consent.
async function consentedClient() {
    const user = newUser();
    const client = createClient(server.base);
    assert.equal((await client.post('/api/signup', user)).status, 201);
    assert.equal((await client.post('/api/ai/consent', {})).status, 201);
    return { client, email: user.email };
}

test('ai chat: every route requires login', async () => {
    const anon = createClient(server.base);
    assert.equal((await anon.get('/api/ai/consent')).status, 401);
    assert.equal((await anon.post('/api/ai/consent', {})).status, 401);
    assert.equal((await anon.get('/api/ai/conversations')).status, 401);
    assert.equal((await anon.get('/api/ai/conversations/1')).status, 401);
    assert.equal((await anon.post('/api/ai/chat', { message: 'hi' })).status, 401);
});

// The consent is asked only at first use: it is stored in userconsent and not stored twice.
test('ai chat: consent is saved once in userconsent and chat is blocked before it', async () => {
    const user = newUser();
    const client = createClient(server.base);
    await client.post('/api/signup', user);
    assert.deepEqual((await client.get('/api/ai/consent')).json, { granted: false });
    assert.equal((await client.post('/api/ai/chat', { message: 'hi' })).status, 403);

    assert.equal((await client.post('/api/ai/consent', {})).status, 201);
    assert.equal((await client.post('/api/ai/consent', {})).status, 201);
    assert.deepEqual((await client.get('/api/ai/consent')).json, { granted: true });

    const { rows } = await pool.query(
        `SELECT c.cns_granted, c.cns_version FROM public.userconsent c
           JOIN public.users u ON u.user_id = c.cns_userid
          WHERE u.user_email = $1 AND c.cns_type = 'ai_usage'`,
        [user.email]
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0].cns_granted, 1);
});

// A conversation is created on the first question, saved, listed, and can be continued.
test('ai chat: conversations are saved, listed, reopened and continued', async () => {
    const { client } = await consentedClient();
    const first = await client.post('/api/ai/chat', { message: 'First question' });
    assert.equal(first.status, 200);
    assert.equal(first.json.answer, 'Fake answer');
    const id = first.json.conversationId;

    const second = await client.post('/api/ai/chat', { message: 'Second question', conversationId: id });
    assert.equal(second.json.conversationId, id);
    // The server sent the saved history to the AI: system prompt + 2 old messages + the new question.
    assert.deepEqual(openAIRequests.at(-1).messages.slice(1).map((m) => m.content),
        ['First question', 'Fake answer', 'Second question']);

    // A new conversation does not carry the old one.
    const other = await client.post('/api/ai/chat', { message: 'Other topic' });
    assert.notEqual(other.json.conversationId, id);
    assert.equal(openAIRequests.at(-1).messages.length, 2);

    const list = (await client.get('/api/ai/conversations')).json.conversations;
    assert.deepEqual(list.map((c) => c.title), ['Other topic', 'First question']);

    const reopened = (await client.get(`/api/ai/conversations/${id}`)).json;
    assert.deepEqual(reopened.messages.map((m) => m.role), ['user', 'assistant', 'user', 'assistant']);
});

// Only the last 6 messages are sent to the AI, however long the conversation is.
test('ai chat: only the last 6 messages are sent as history', async () => {
    const { client } = await consentedClient();
    let id;
    for (let i = 1; i <= 5; i += 1) {
        id = (await client.post('/api/ai/chat', { message: `Q${i}`, conversationId: id })).json.conversationId;
    }
    // The 5th question: system prompt + the last 6 saved messages + the new question = 8.
    assert.equal(openAIRequests.at(-1).messages.length, 8);
    assert.equal(openAIRequests.at(-1).messages[1].content, 'Q2');
});

// Conversations are private: another user gets 404, both when reading and when continuing.
test('ai chat: other users cannot read or continue a conversation', async () => {
    const { client: owner } = await consentedClient();
    const id = (await owner.post('/api/ai/chat', { message: 'Private' })).json.conversationId;

    const { client: stranger } = await consentedClient();
    assert.deepEqual((await stranger.get('/api/ai/conversations')).json.conversations, []);
    assert.equal((await stranger.get(`/api/ai/conversations/${id}`)).status, 404);
    assert.equal((await stranger.post('/api/ai/chat', { message: 'Hi', conversationId: id })).status, 404);
    assert.equal((await stranger.get('/api/ai/conversations/abc')).status, 404);
});

test('ai chat: rejects empty and too long messages', async () => {
    const { client } = await consentedClient();
    assert.equal((await client.post('/api/ai/chat', { message: '   ' })).status, 400);
    assert.equal((await client.post('/api/ai/chat', { message: 'x'.repeat(2001) })).status, 400);
    assert.equal((await client.post('/api/ai/chat', {})).status, 400);
});
