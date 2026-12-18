'use strict';

// API TESTS: the AI chat (consent, conversations, input rules, provider errors, conversation list).
// Gemini is replaced by a fake whose answer each test can choose (`providerResponse`), so nothing
// reaches the real API, nothing costs money and no API key is needed.
// The rate limit (20 requests per IP) would stop a file this big, so it is raised with
// AI_RATE_LIMIT_MAX. The limit itself is tested in ai-chat-rate-limit.test.js (its own file/process).
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, createClient, newUser, pool } = require('./helpers');

process.env.GEMINI_API_KEY = 'test-key'; // mock key; the real API is never called
process.env.AI_RATE_LIMIT_MAX = '1000';
const realFetch = global.fetch;
const defaultAnswer = () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Fake answer' }] } }] }), {
    status: 200, headers: { 'content-type': 'application/json' },
});
let providerResponse = defaultAnswer;
let providerCalls = 0;
const providerRequests = []; // bodies of the requests that "reached" the provider
global.fetch = async (url, options) => {
    if (String(url).startsWith('https://generativelanguage.googleapis.com/')) {
        providerCalls += 1;
        providerRequests.push(JSON.parse(options.body));
        return providerResponse();
    }
    return realFetch(url, options);
};

let server;
test.before(async () => { server = await startServer(); });
test.beforeEach(() => { providerResponse = defaultAnswer; }); // a test that breaks the provider must not affect the next one
test.after(async () => { global.fetch = realFetch; await server.close(); });

// A new signed-in user who has already given the AI consent.
async function consentedClient() {
    const user = newUser();
    const client = createClient(server.base);
    assert.equal((await client.post('/api/signup', user)).status, 201);
    assert.equal((await client.post('/api/ai/consent', {})).status, 201);
    const { rows } = await pool.query('SELECT user_id FROM public.users WHERE user_email = $1', [user.email]);
    return { client, email: user.email, userId: rows[0].user_id };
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
    // The server sent the saved history to the AI: 2 old messages + the new question (the system prompt is separate).
    assert.deepEqual(providerRequests.at(-1).contents.map((m) => m.parts[0].text),
        ['First question', 'Fake answer', 'Second question']);

    // A new conversation does not carry the old one.
    const other = await client.post('/api/ai/chat', { message: 'Other topic' });
    assert.notEqual(other.json.conversationId, id);
    assert.equal(providerRequests.at(-1).contents.length, 1);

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
    // The 5th question: the last 6 saved messages + the new question = 7.
    assert.equal(providerRequests.at(-1).contents.length, 7);
    assert.equal(providerRequests.at(-1).contents[0].parts[0].text, 'Q2');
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
        'answer is empty': { respond: () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: ' ' }] } }] }), { status: 200 }), status: 502 },
    };
    for (const [label, { respond, status }] of Object.entries(cases)) {
        providerResponse = respond;
        const res = await client.post('/api/ai/chat', { message: 'Will this work?' });
        assert.equal(res.status, status, label);
        assert.equal(typeof res.json.error, 'string', `${label}: a message is returned`);
        assert.equal(res.json.answer, undefined, `${label}: no answer`);
        // The error text must never leak the provider details or our key.
        assert.doesNotMatch(res.text, /test-key|gemini|google/i, label);
    }
    assert.deepEqual(await savedCounts(userId), { conversations: 0, messages: 0 });
});

// A failure in the middle of an existing conversation must leave that conversation as it was.
test('ai chat: a failed answer does not change an existing conversation', async () => {
    const { client, userId } = await consentedClient();
    providerResponse = () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'First answer' }] } }] }), { status: 200 });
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
    const key = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    const callsBefore = providerCalls;
    try {
        const res = await client.post('/api/ai/chat', { message: 'Hello?' });
        assert.equal(res.status, 503);
        assert.equal(providerCalls, callsBefore, 'the provider must not be called without a key');
    } finally {
        process.env.GEMINI_API_KEY = key;
    }
    assert.deepEqual(await savedCounts(userId), { conversations: 0, messages: 0 });
});

// A conversation id must be a positive integer that fits the database column and belongs to the user.
// Anything else is "not found" (404) and must not start a conversation or reach the provider.
// null means "start a new conversation" and works.
test('ai chat: invalid conversation ids give 404 and call no provider', async () => {
    const { client } = await consentedClient();
    const callsBefore = providerRequests.length;
    for (const conversationId of [0, -1, 1.5, 'abc', 2147483648, true]) {
        const res = await client.post('/api/ai/chat', { message: 'Hi', conversationId });
        assert.equal(res.status, 404, `conversationId ${JSON.stringify(conversationId)}`);
    }
    assert.equal(providerRequests.length, callsBefore);
    assert.deepEqual((await client.get('/api/ai/conversations')).json.conversations, []);

    assert.equal((await client.post('/api/ai/chat', { message: 'Hi', conversationId: null })).status, 200);
});

// The message must be a string; spaces around it are cut off before it is sent.
test('ai chat: only string messages are accepted and spaces are trimmed', async () => {
    const { client } = await consentedClient();
    for (const message of [42, ['hi'], null]) {
        assert.equal((await client.post('/api/ai/chat', { message })).status, 400, JSON.stringify(message));
    }
    assert.equal((await client.post('/api/ai/chat', '"just a string"')).status, 400);

    assert.equal((await client.post('/api/ai/chat', { message: '   padded question  \n' })).status, 200);
    assert.equal(providerRequests.at(-1).contents.at(-1).parts[0].text, 'padded question');
});

// The message limit is 2,000 characters: exactly 2,000 is accepted (2,001 -> 400 is tested in ai-chat.test.js).
// The full text must reach the provider unchanged.
test('ai chat: a message of exactly 2,000 characters is accepted', async () => {
    const { client } = await consentedClient();
    const message = 'x'.repeat(2000);
    const res = await client.post('/api/ai/chat', { message });
    assert.equal(res.status, 200);
    assert.equal(providerRequests.at(-1).contents.at(-1).parts[0].text, message);
});

// The title in the list is the first question: line breaks and repeated spaces become one space and
// it is cut to 60 characters (the column is varchar(60), so a longer title would make the save fail).
//
test('ai chat: a long first question becomes a clean title of at most 60 characters', async () => {
    const { client } = await consentedClient();
    const res = await client.post('/api/ai/chat', { message: `How   often\n\nshould I   feed ${'y'.repeat(100)}` });
    assert.equal(res.status, 200);
    const [conversation] = (await client.get('/api/ai/conversations')).json.conversations;
    assert.equal(conversation.title, `How often should I feed ${'y'.repeat(100)}`.slice(0, 60));
});

// Consent is checked before the conversation: continuing an old conversation is refused when the
// consent is missing. The user owns the conversation, so a 403 can only come from the consent check.
//
test('ai chat: continuing a conversation without consent gives 403', async () => {
    const { client, email } = await consentedClient();
    const id = (await client.post('/api/ai/chat', { message: 'Before withdrawing' })).json.conversationId;
    await pool.query(
        `UPDATE public.userconsent SET cns_granted = 0
          WHERE cns_type = 'ai_usage' AND cns_userid = (SELECT user_id FROM public.users WHERE user_email = $1)`,
        [email]);
    const callsBefore = providerRequests.length;
    assert.equal((await client.post('/api/ai/chat', { message: 'After', conversationId: id })).status, 403);
    assert.equal(providerRequests.length, callsBefore);
});

// The list shows at most 30 conversations, newest first, so the history menu stays short.
// 35 mock conversations are created; "Mock 34" is the newest and "Mock 5" is the oldest one that still fits.
test('ai chat: the conversation list has at most 30 items, newest first', async () => {
    const user = newUser();
    const client = createClient(server.base);
    assert.equal((await client.post('/api/signup', user)).status, 201);
    assert.equal((await client.post('/api/ai/consent', {})).status, 201);
    const { rows } = await pool.query('SELECT user_id FROM public.users WHERE user_email = $1', [user.email]);
    const userId = rows[0].user_id;

    // Mock data: conversation i was last updated i minutes after the first one.
    await pool.query(
        `INSERT INTO public.aiconversation (aic_userid, aic_title, aic_updatedt)
         SELECT $1, 'Mock ' || i, now() - interval '1 day' + i * interval '1 minute'
           FROM generate_series(0, 34) AS i`,
        [userId]);

    const res = await client.get('/api/ai/conversations');
    assert.equal(res.status, 200);
    const titles = res.json.conversations.map((c) => c.title);
    assert.equal(titles.length, 30);
    assert.equal(titles[0], 'Mock 34', 'newest first');
    assert.equal(titles[29], 'Mock 5', 'the 5 oldest are left out');
});
