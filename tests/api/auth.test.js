'use strict';

// API TESTS: signup, login, sessions, logout, page access, JSON body size limit.
// --------------------------------------------------------
// These start the real Express app and send real HTTP requests to it, against the TEST
// database. They cover the backend rules in backend/server.js and backend/passwordService.js:
// what is accepted, what is rejected and with which status code.
// Status codes used: 200/201 = ok, 302 = redirect, 400 = bad input, 401 = not logged in or
// wrong credentials, 409 = conflict (already exists).
const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { startServer, createClient, newUser, pool } = require('./helpers');

let server;
test.before(async () => { server = await startServer(); });
test.after(async () => { await server.close(); });

// Happy path of registration. After POST /api/signup the user must be (1) created, (2)
// automatically logged in (session cookie set, so /api/me works), and (3) have their marketing
// choice saved in the userconsent table (here the user ticked the optional box -> granted = 1).
test('signup: creates the account, logs the user in, stores consent', async () => {
    const c = createClient(server.base);
    const u = newUser({ consent: { privacy: true, marketing: true } });
    const res = await c.post('/api/signup', u);
    assert.equal(res.status, 201, `signup failed: ${res.text}`);
    assert.ok(c.token, 'session cookie is set');

    const me = await c.get('/api/me');
    assert.equal(me.status, 200);
    assert.equal(me.json.user.name, u.name);

    const { rows } = await pool.query(
        `SELECT cns_granted, cns_version FROM public.userconsent c
           JOIN public.users x ON x.user_id = c.cns_userid WHERE x.user_email = $1`, [u.email]);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].cns_granted, 1);
    const { rows: profileRows } = await pool.query(
        'SELECT user_profile, user_person FROM public.users WHERE user_email = $1', [u.email]);
    assert.deepEqual(profileRows[0], { user_profile: 2, user_person: 3 });
});

// Security (spec 7.2): we read the row straight from the database and check that the password
// was never stored as plain text, only as a 128-hex-character scrypt hash.
test('signup: password is stored hashed, never in plain text', async () => {
    const c = createClient(server.base);
    const u = newUser();
    await c.post('/api/signup', u);
    const { rows } = await pool.query(
        'SELECT user_password_hash, user_password_salt FROM public.users WHERE user_email = $1', [u.email]);
    assert.notEqual(rows[0].user_password_hash, u.password);
    assert.match(rows[0].user_password_hash, /^[0-9a-f]{128}$/);
});

// The browser form validates too, but the server must not trust it (anyone can call the API
// directly). Each case below is a valid signup with exactly ONE thing broken; every one must
// be rejected with 400. The loop uses the case label as the assertion message, so a failure
// tells you which case broke.
test('signup: validation errors return 400', async () => {
    const c = createClient(server.base);
    const cases = {
        'name with spaces': { name: 'two words' },
        'empty name': { name: '' },
        'bad email': { email: 'not-an-email' },
        'weak password': { password: 'short' },
        'password without symbol': { password: 'Password1' },
        'bad phone': { phone: '123' },
        'no privacy consent': { consent: { privacy: false } },   // privacy policy is mandatory (7.3)
        'missing consent': { consent: undefined },
    };
    for (const [label, override] of Object.entries(cases)) {
        const res = await c.post('/api/signup', newUser(override));
        assert.equal(res.status, 400, label);
    }
});

// Email and phone identify a person, so each may be registered once. The email check is
// case-insensitive: USER@X.COM is the same account as user@x.com. Each duplicate attempt uses
// a fresh client (a different "browser") and must get 409 without creating a second account.
test('signup: duplicate email (case-insensitive) and duplicate phone return 409', async () => {
    const c = createClient(server.base);
    const u = newUser();
    assert.equal((await c.post('/api/signup', u)).status, 201);

    const sameEmail = newUser({ email: u.email.toUpperCase() });
    assert.equal((await createClient(server.base).post('/api/signup', sameEmail)).status, 409);

    const samePhone = newUser({ phone: u.phone });
    assert.equal((await createClient(server.base).post('/api/signup', samePhone)).status, 409);
});

// Login: the right credentials start a session. For failures the server must answer the same
// way whether the email exists or not (same status AND same body); otherwise an attacker could
// use the login form to find out which emails are registered.
test('login: success sets a session; wrong password and unknown email give the same 401', async () => {
    const u = newUser();
    await createClient(server.base).post('/api/signup', u);

    const ok = createClient(server.base);
    assert.equal((await ok.post('/api/login', { email: u.email, password: u.password })).status, 200);
    assert.equal((await ok.get('/api/me')).status, 200);

    const wrong = await createClient(server.base).post('/api/login', { email: u.email, password: 'Wrong123!' });
    const unknown = await createClient(server.base).post('/api/login', { email: 'nobody@example.com', password: 'Wrong123!' });
    assert.equal(wrong.status, 401);
    assert.equal(unknown.status, 401);
    assert.deepEqual(wrong.json, unknown.json, 'must not reveal whether the email exists');
});

// Edge cases of the login input: an empty body is treated as bad credentials (401), and a
// password that breaks the format rules is rejected with 400 before any database lookup.
test('login: malformed input is rejected', async () => {
    const c = createClient(server.base);
    assert.equal((await c.post('/api/login', {})).status, 401);
    assert.equal((await c.post('/api/login', { email: 'a@b.co', password: 'short' })).status, 400);
});

// /api/me tells the page who is logged in. Three kinds of "not logged in" must all give 401:
// no cookie, a well-formed token the server never issued, and a malformed token.
test('session: /api/me requires a valid cookie', async () => {
    const c = createClient(server.base);
    assert.equal((await c.get('/api/me')).status, 401);
    c.token = 'x'.repeat(43); // well-formed (43 chars) but unknown token
    assert.equal((await c.get('/api/me')).status, 401);
    c.token = 'garbage';
    assert.equal((await c.get('/api/me')).status, 401);
});

// Sessions have an expiry date in the database (30 days today). We log in, confirm access,
// then move the session's expires_at into the past directly in the database and confirm the
// same cookie is now rejected. (If the 10-minute inactivity rule from spec 7.2 is implemented
// later, add a test like this one for it.)
test('session: an expired session is rejected', async () => {
    const c = createClient(server.base);
    const u = newUser();
    await c.post('/api/signup', u);
    assert.equal((await c.get('/api/me')).status, 200);
    await pool.query(
        `UPDATE public.app_sessions SET expires_at = now() - interval '1 minute'
          WHERE user_id = (SELECT user_id FROM public.users WHERE user_email = $1)`, [u.email]);
    assert.equal((await c.get('/api/me')).status, 401);
});

// Logout must revoke the session on the SERVER, not just delete the browser cookie. We save
// the token before logout and replay it from a second client afterwards: if the server only
// cleared the cookie, the saved (stolen) token would still work.
test('logout: revokes the session on the server', async () => {
    const c = createClient(server.base);
    await c.post('/api/signup', newUser());
    const stolen = c.token;
    assert.equal((await c.post('/api/logout')).status, 200);
    assert.equal(c.token, null);

    const replay = createClient(server.base);
    replay.token = stolen;
    assert.equal((await replay.get('/api/me')).status, 401, 'old token must not work after logout');
});

// JWT (course requirement): after signup/login the cookie must hold a real JWT (3 dot-separated
// parts) whose payload names the user and has an expiry, signed with the server secret.
test('jwt: login issues a signed JWT with the user id and an expiry', async () => {
    const u = newUser();
    await createClient(server.base).post('/api/signup', u);
    const c = createClient(server.base);
    assert.equal((await c.post('/api/login', { email: u.email, password: u.password })).status, 200);
    assert.equal(c.token.split('.').length, 3, 'cookie is a JWT');
    const payload = jwt.decode(c.token);
    const { rows } = await pool.query('SELECT user_id FROM public.users WHERE user_email = $1', [u.email]);
    assert.equal(payload.sub, String(rows[0].user_id));
    assert.ok(payload.exp > Math.floor(Date.now() / 1000), 'has a future expiry');
    assert.equal((await c.get('/api/me')).status, 200, 'the JWT authenticates protected routes');
});

// A JWT signed with a different secret, an "alg: none" token, and a valid JWT with a tampered
// payload must all be rejected. We reuse a real session id so only the JWT check can stop them.
test('jwt: forged, unsigned and tampered tokens are rejected', async () => {
    const c = createClient(server.base);
    await c.post('/api/signup', newUser());
    const real = c.token;
    const { jti, sub } = jwt.decode(real);

    c.token = jwt.sign({ sub, jti }, 'some-other-secret', { expiresIn: 60 });
    assert.equal((await c.get('/api/me')).status, 401, 'wrong secret');

    const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    c.token = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub, jti })}.`;
    assert.equal((await c.get('/api/me')).status, 401, 'alg none');

    const [h, , sig] = real.split('.');
    c.token = `${h}.${b64({ sub: '999999', jti })}.${sig}`;
    assert.equal((await c.get('/api/me')).status, 401, 'tampered payload');

    c.token = real;
    assert.equal((await c.get('/api/me')).status, 200, 'the untouched token still works');
});

// A JWT whose own exp has passed is rejected even though its signature is valid and the
// session row in the database is still alive. We sign it with the real server secret by
// re-signing the payload of a genuine token (the dev secret is the fallback used in tests).
test('jwt: an expired JWT is rejected', async () => {
    const c = createClient(server.base);
    await c.post('/api/signup', newUser());
    const { sub, jti } = jwt.decode(c.token);
    const secret = process.env.JWT_SECRET || 'happy-puppy-dev-only-secret';
    c.token = jwt.sign({ sub, jti }, secret, { expiresIn: -10 });
    assert.equal((await c.get('/api/me')).status, 401);
});

// Page access rules: an anonymous visitor to /app is sent back to the landing page, and a
// signed-in visitor to / is sent straight to /app. Redirects are not followed by our client,
// so we can check the 302 status and the Location header.
test('pages: /app redirects anonymous users to /, and / redirects signed-in users to /app', async () => {
    const anon = createClient(server.base);
    const app = await anon.get('/app');
    assert.equal(app.status, 302);
    assert.equal(app.headers.get('location'), '/');

    await anon.post('/api/signup', newUser());
    const home = await anon.get('/');
    assert.equal(home.status, 302);
    assert.equal(home.headers.get('location'), '/app');
});

// General server hardening:
//   - broken JSON in the request body gives a clean 400 (not a 500 with a stack trace),
//   - private project files (SQL dump, backend code, .env, docs) are NOT downloadable: the
//     server only serves a fixed list of site files, never the whole project folder.
test('server: malformed JSON gives 400 and private files are not served', async () => {
    const res = await fetch(`${server.base}/api/login`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: '{bad',
    });
    assert.equal(res.status, 400);
    for (const p of ['/database_backup.sql', '/backend/server.js', '/.env', '/docs/APP.md']) {
        assert.equal((await fetch(server.base + p)).status, 404, p);
    }
});

// JSON body size limit (express.json({ limit: '40kb' })). A body that is too big is the client's
// mistake, so the answer must be 413 and never 500. /api/login is used because it fails cleanly
// without needing a user. Status 413 = request too large.
test('body limit: a 50 KB JSON body is rejected with 413, not 500', async () => {
    const res = await createClient(server.base).post('/api/login', { email: 'a@x.com', password: 'x', padding: 'x'.repeat(50 * 1024) });
    assert.equal(res.status, 413);
});

// A body just under the limit must still be handled by the route (wrong login -> 401).
test('body limit: a 39 KB JSON body is still processed normally', async () => {
    const res = await createClient(server.base).post('/api/login', { email: 'nobody@example.com', password: 'wrong-pass-1', padding: 'x'.repeat(39 * 1024) });
    assert.equal(res.status, 401);
});
