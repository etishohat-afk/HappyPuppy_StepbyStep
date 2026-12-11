'use strict';

// API TESTS: "עדכון פרטי משתמש" - PUT /api/me updates name, email, phone and (optionally) the password.
// Changing the email or the password needs the current password again.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, createClient, newUser } = require('./helpers');

let server;
test.before(async () => { server = await startServer(); });
test.after(async () => { await server.close(); });

// Signs up a fresh user and returns the logged-in client with the signup data.
async function signedUp() {
    const c = createClient(server.base);
    const u = newUser();
    await c.post('/api/signup', u);
    return { c, u };
}

const body = (u, extra = {}) => ({ name: u.name, email: u.email, phone: u.phone, ...extra });

test('update-user: GET /api/me returns name, email and phone', async () => {
    const { c, u } = await signedUp();
    const { user } = (await c.get('/api/me')).json;
    assert.deepEqual(user, { name: u.name, email: u.email, phone: u.phone });
});

test('update-user: requires a session', async () => {
    const res = await createClient(server.base).put('/api/me', { name: 'x', email: 'a@b.co', phone: '0501234567' });
    assert.equal(res.status, 401);
});

test('update-user: name and phone change without the password; email is stored lowercase', async () => {
    const { c, u } = await signedUp();
    const other = newUser();
    const res = await c.put('/api/me', body(u, { name: `new${other.name}`, phone: other.phone }));
    assert.equal(res.status, 200);
    assert.deepEqual((await c.get('/api/me')).json.user, { name: `new${other.name}`, email: u.email, phone: other.phone });
});

test('update-user: changing the email needs the current password, then login uses the new email', async () => {
    const { c, u } = await signedUp();
    const other = newUser();
    const newEmail = other.email.toUpperCase();

    const noPassword = await c.put('/api/me', body(u, { email: newEmail }));
    assert.equal(noPassword.status, 403);
    const wrongPassword = await c.put('/api/me', body(u, { email: newEmail, currentPassword: 'Wrong123!' }));
    assert.equal(wrongPassword.status, 403);
    assert.equal((await c.get('/api/me')).json.user.email, u.email, 'nothing changed after the rejections');

    const ok = await c.put('/api/me', body(u, { email: newEmail, currentPassword: u.password }));
    assert.equal(ok.status, 200);
    assert.equal(ok.json.user.email, other.email);
    const login = await createClient(server.base).post('/api/login', { email: other.email, password: u.password });
    assert.equal(login.status, 200);
    const oldLogin = await createClient(server.base).post('/api/login', { email: u.email, password: u.password });
    assert.equal(oldLogin.status, 401);
});

test('update-user: new password works, old one stops, other sessions are logged out, this one stays', async () => {
    const { c, u } = await signedUp();
    const second = createClient(server.base);
    await second.post('/api/login', { email: u.email, password: u.password });

    const weak = await c.put('/api/me', body(u, { newPassword: 'short', currentPassword: u.password }));
    assert.equal(weak.status, 400);

    const res = await c.put('/api/me', body(u, { newPassword: 'Kitten456!', currentPassword: u.password }));
    assert.equal(res.status, 200);
    assert.equal((await c.get('/api/me')).status, 200, 'the session that changed the password stays logged in');
    assert.equal((await second.get('/api/me')).status, 401, 'other sessions are logged out');
    assert.equal((await createClient(server.base).post('/api/login', { email: u.email, password: u.password })).status, 401);
    assert.equal((await createClient(server.base).post('/api/login', { email: u.email, password: 'Kitten456!' })).status, 200);
});

test('update-user: validates the fields', async () => {
    const { c, u } = await signedUp();
    assert.equal((await c.put('/api/me', body(u, { name: 'has space' }))).status, 400);
    assert.equal((await c.put('/api/me', body(u, { name: '' }))).status, 400);
    assert.equal((await c.put('/api/me', body(u, { email: 'not-an-email' }))).status, 400);
    assert.equal((await c.put('/api/me', body(u, { phone: '123' }))).status, 400);
    assert.equal((await c.put('/api/me', body(u, { phone: 501234567 }))).status, 400);
});

test('update-user: an email or phone that belongs to someone else gives 409', async () => {
    const { c, u } = await signedUp();
    const { u: other } = await signedUp();
    const emailTaken = await c.put('/api/me', body(u, { email: other.email, currentPassword: u.password }));
    assert.equal(emailTaken.status, 409);
    const phoneTaken = await c.put('/api/me', body(u, { phone: other.phone }));
    assert.equal(phoneTaken.status, 409);
    assert.deepEqual((await c.get('/api/me')).json.user, { name: u.name, email: u.email, phone: u.phone });
});
