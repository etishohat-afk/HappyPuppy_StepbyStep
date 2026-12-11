'use strict';

// API TESTS: the AI chat rate limit (20 requests per 15 minutes per IP, counted in server memory).
// This test is in its OWN file on purpose: every test file runs in its own process, so using up the
// limit here cannot make the requests of the other AI tests fail with 429.
// `fetch` is replaced by a fake answer, so nothing reaches the real API and nothing costs money.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, createClient, newUser } = require('./helpers');

process.env.OPENAI_API_KEY = 'test-key'; // mock key; the real API is never called
const realFetch = global.fetch;
let providerCalls = 0;
global.fetch = async (url, options) => {
    if (String(url).startsWith('https://api.openai.com/')) {
        providerCalls += 1;
        return new Response(JSON.stringify({ choices: [{ message: { content: 'Fake answer' } }] }), { status: 200 });
    }
    return realFetch(url, options);
};

let server;
test.before(async () => { server = await startServer(); });
test.after(async () => { global.fetch = realFetch; await server.close(); });

// The first 20 questions are answered, the 21st is refused with 429 before it reaches the provider,
// and the limit applies to the IP, so even another signed-in user is refused.
test('ai chat: the 21st request in the window gets 429 and does not call the provider', async () => {
    const user = newUser();
    const client = createClient(server.base);
    assert.equal((await client.post('/api/signup', user)).status, 201);
    assert.equal((await client.post('/api/ai/consent', {})).status, 201);

    for (let i = 1; i <= 20; i += 1) {
        const res = await client.post('/api/ai/chat', { message: `Question ${i}` });
        assert.equal(res.status, 200, `request ${i} is allowed`);
    }
    assert.equal(providerCalls, 20);

    const refused = await client.post('/api/ai/chat', { message: 'Question 21' });
    assert.equal(refused.status, 429);
    assert.equal(typeof refused.json.error, 'string');
    assert.equal(providerCalls, 20, 'the refused request must not reach the provider');

    // Same IP, different person: still refused (the limit is per IP, not per user).
    const other = createClient(server.base);
    assert.equal((await other.post('/api/signup', newUser())).status, 201);
    assert.equal((await other.post('/api/ai/chat', { message: 'Hi' })).status, 429);
});
