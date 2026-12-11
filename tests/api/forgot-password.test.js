'use strict';

// API TESTS: "I forgot my password" (request a reset link, then choose a new password).
// Email delivery is a MOCK: the server prints the reset link to the console (backend/mailer.js).
// These tests run the server in the same process, so they capture that console line to get the link,
// exactly as a person would copy it from the terminal.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, createClient, newUser, pool } = require('./helpers');

let server;
test.before(async () => { server = await startServer(); });
test.after(async () => { await server.close(); });

// Calls fn() while collecting every reset link printed by the mock mailer. Returns the links.
async function captureLinks(fn) {
    const links = [];
    const original = console.log;
    console.log = (...args) => {
        const match = /(https?:\/\/\S+\/reset-password\?token=([A-Za-z0-9_-]+))/.exec(args.join(' '));
        if (match) links.push({ url: match[1], token: match[2] });
        else original(...args);
    };
    try { await fn(); } finally { console.log = original; }
    return links;
}

async function signUp() {
    const c = createClient(server.base);
    const u = newUser();
    assert.equal((await c.post('/api/signup', u)).status, 201);
    return { c, u };
}

// Privacy: the answer must be identical for a registered and an unregistered email, otherwise the
// endpoint tells strangers who has an account. No token may be created for the unknown email.
test('forgot-password: same answer for known and unknown emails; no token for unknown', async () => {
    const { u } = await signUp();
    const anon = createClient(server.base);
    const unknown = newUser().email;
    let known, missing;
    const links = await captureLinks(async () => {
        known = await anon.post('/api/forgot-password', { email: u.email });
        missing = await anon.post('/api/forgot-password', { email: unknown });
    });
    assert.equal(known.status, 200);
    assert.equal(missing.status, 200);
    assert.deepEqual(known.json, missing.json);
    assert.equal(links.length, 1, 'only the registered email gets a link');
    assert.ok(links[0].url.startsWith(server.base), 'the link points at this server');
    const { rowCount } = await pool.query(
        `SELECT 1 FROM public.password_resets r JOIN public.users x ON x.user_id = r.user_id
          WHERE lower(x.user_email) = lower($1)`, [unknown]);
    assert.equal(rowCount, 0);
});

test('forgot-password: a malformed email is rejected with 400', async () => {
    const anon = createClient(server.base);
    assert.equal((await anon.post('/api/forgot-password', { email: 'nope' })).status, 400);
    assert.equal((await anon.post('/api/forgot-password', {})).status, 400);
    assert.equal((await anon.post('/api/forgot-password', { email: 123 })).status, 400);
});

// The whole flow: the new password works, the old one does not, a session that was open before the
// reset is logged out, and the same link cannot be used a second time.
test('reset-password: sets the new password, logs out old sessions, link works only once', async () => {
    const { c, u } = await signUp();
    const [link] = await captureLinks(() => createClient(server.base).post('/api/forgot-password', { email: u.email }));
    assert.ok(link, 'a reset link was printed');
    assert.equal((await c.get('/api/me')).status, 200, 'logged in before the reset');

    const newPassword = 'Brand-new9!';
    const res = await createClient(server.base).post('/api/reset-password', { token: link.token, password: newPassword });
    assert.equal(res.status, 200, res.text);

    assert.equal((await c.get('/api/me')).status, 401, 'the old session was revoked');
    assert.equal((await createClient(server.base).post('/api/login', { email: u.email, password: u.password })).status, 401);
    assert.equal((await createClient(server.base).post('/api/login', { email: u.email, password: newPassword })).status, 200);

    const again = await createClient(server.base).post('/api/reset-password', { token: link.token, password: 'Another-1!' });
    assert.equal(again.status, 400, 'a used link is rejected');
    assert.equal((await createClient(server.base).post('/api/login', { email: u.email, password: newPassword })).status, 200,
        'the password was not changed again');
});

// Security (spec 7.2): only the hash of the token is stored, like session tokens.
test('forgot-password: the token itself is never stored, only its hash', async () => {
    const { u } = await signUp();
    const [link] = await captureLinks(() => createClient(server.base).post('/api/forgot-password', { email: u.email }));
    const { rows } = await pool.query(
        `SELECT r.token_hash FROM public.password_resets r JOIN public.users x ON x.user_id = r.user_id
          WHERE x.user_email = $1`, [u.email]);
    assert.equal(rows.length, 1);
    assert.notEqual(rows[0].token_hash, link.token);
    assert.match(rows[0].token_hash, /^[0-9a-f]{64}$/);
});

test('reset-password: expired, garbage and missing tokens are rejected', async () => {
    const { u } = await signUp();
    const [link] = await captureLinks(() => createClient(server.base).post('/api/forgot-password', { email: u.email }));
    await pool.query(
        `UPDATE public.password_resets SET expires_at = now() - interval '1 minute'
          WHERE user_id = (SELECT user_id FROM public.users WHERE user_email = $1)`, [u.email]);

    const anon = createClient(server.base);
    const password = 'Brand-new9!';
    assert.equal((await anon.post('/api/reset-password', { token: link.token, password })).status, 400, 'expired');
    assert.equal((await anon.post('/api/reset-password', { token: 'x'.repeat(43), password })).status, 400, 'unknown');
    assert.equal((await anon.post('/api/reset-password', { token: 'garbage', password })).status, 400, 'malformed');
    assert.equal((await anon.post('/api/reset-password', { password })).status, 400, 'missing');
    assert.equal((await createClient(server.base).post('/api/login', { email: u.email, password: u.password })).status, 200,
        'the old password still works');
});

// A weak new password must be rejected WITHOUT burning the link, so the user can try again.
test('reset-password: a weak password is rejected and the link stays usable', async () => {
    const { u } = await signUp();
    const [link] = await captureLinks(() => createClient(server.base).post('/api/forgot-password', { email: u.email }));
    const anon = createClient(server.base);
    assert.equal((await anon.post('/api/reset-password', { token: link.token, password: 'short' })).status, 400);
    assert.equal((await anon.post('/api/reset-password', { token: link.token, password: 'NoNumbers!!' })).status, 400);
    assert.equal((await anon.post('/api/reset-password', { token: link.token, password: 'Fine-pass1!' })).status, 200);
});

// Asking again replaces the earlier link (only the newest one works).
test('forgot-password: a newer link replaces the older one', async () => {
    const { u } = await signUp();
    const anon = createClient(server.base);
    const first = (await captureLinks(() => anon.post('/api/forgot-password', { email: u.email })))[0];
    const second = (await captureLinks(() => anon.post('/api/forgot-password', { email: u.email })))[0];
    assert.notEqual(first.token, second.token);
    assert.equal((await anon.post('/api/reset-password', { token: first.token, password: 'Fine-pass1!' })).status, 400);
    assert.equal((await anon.post('/api/reset-password', { token: second.token, password: 'Fine-pass1!' })).status, 200);
});

// Anti-spam: one inbox can only be sent 3 links per 15 minutes. Further requests still get the same
// generic answer (so nothing is revealed) but no new link is created.
test('forgot-password: limited to 3 links per email per window', async () => {
    const { u } = await signUp();
    const anon = createClient(server.base);
    const replies = [];
    const links = await captureLinks(async () => {
        for (let i = 0; i < 5; i++) replies.push(await anon.post('/api/forgot-password', { email: u.email }));
    });
    assert.equal(links.length, 3);
    assert.ok(replies.every((r) => r.status === 200));
});

// The page that receives the token must not leak it through the Referer header or the cache.
test('GET /reset-password: served with no-referrer and no-store', async () => {
    const res = await createClient(server.base).get('/reset-password?token=abc');
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
    assert.match(res.headers.get('cache-control'), /no-store/);
});

// Deleting the account (spec 7.3) must also remove pending reset tokens (FK ON DELETE CASCADE).
test('delete-account: also removes the pending reset tokens', async () => {
    const { c, u } = await signUp();
    await captureLinks(() => c.post('/api/forgot-password', { email: u.email }));
    const { rows: [{ user_id: userId }] } = await pool.query(
        'SELECT user_id FROM public.users WHERE user_email = $1', [u.email]);
    assert.equal((await pool.query('SELECT 1 FROM public.password_resets WHERE user_id = $1', [userId])).rowCount, 1);
    assert.equal((await c.post('/api/delete-account', { email: u.email, password: u.password })).status, 200);
    assert.equal((await pool.query('SELECT 1 FROM public.password_resets WHERE user_id = $1', [userId])).rowCount, 0);
});
