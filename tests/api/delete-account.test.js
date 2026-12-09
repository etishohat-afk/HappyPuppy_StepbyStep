'use strict';

// API TESTS: account deletion (spec 7.3 - "Right to be Forgotten").
// The user can erase the account and all identifiable data. POST /api/delete-account asks for
// the email and password again (as proof of ownership) and then calls the SQL function
// public.erase_user, which deletes the user and everything linked to them.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer, createClient, newUser, pool } = require('./helpers');

let server;
test.before(async () => { server = await startServer(); });
test.after(async () => { await server.close(); });

// Safety check: with the wrong password nothing may be deleted. We confirm that the request is
// rejected (401) and that the user's session still works afterwards, i.e. the account still exists.
test('7.3 delete-account: wrong password does not delete anything', async () => {
    const c = createClient(server.base);
    const u = newUser();
    await c.post('/api/signup', u);
    const res = await c.post('/api/delete-account', { email: u.email, password: 'Wrong123!' });
    assert.equal(res.status, 401);
    assert.equal((await c.get('/api/me')).status, 200);
});

// The full erasure. Steps:
//   1. Create a user who has data in several tables: a dog, a consent record and a session.
//   2. Delete the account with the correct password.
//   3. Count rows in each table directly in the database: all of the user's data must be gone
//      (the foreign keys cascade), and exactly one row must be added to erasurerequest. That
//      table keeps only the numeric user id (no personal data) so an erasure can be re-applied
//      after restoring a backup.
//   4. Logging in with the old credentials must fail.
test('7.3 delete-account: removes the user, their dogs, consents and sessions; logs the erasure', async () => {
    const c = createClient(server.base);
    const u = newUser();
    await c.post('/api/signup', u);
    const typeId = (await c.get('/api/dogs/params')).json.breeds[0].id;
    await c.post('/api/dogs', {
        name: 'Bye', typeId, weight: '5', birthdate: '2024-01-01', activityLevel: 1, isMale: false,
    });
    const { rows: [{ user_id: userId }] } = await pool.query(
        'SELECT user_id FROM public.users WHERE user_email = $1', [u.email]);

    const res = await c.post('/api/delete-account', { email: u.email, password: u.password });
    assert.equal(res.status, 200);

    // Counts rows for this user id in a table (the SQL is passed in by each assertion below).
    const count = async (sql) => Number((await pool.query(sql, [userId])).rows[0].n);
    assert.equal(await count('SELECT count(*) AS n FROM public.users WHERE user_id = $1'), 0);
    assert.equal(await count('SELECT count(*) AS n FROM public.dogs WHERE dog_owner = $1'), 0);
    assert.equal(await count('SELECT count(*) AS n FROM public.userconsent WHERE cns_userid = $1'), 0);
    assert.equal(await count('SELECT count(*) AS n FROM public.app_sessions WHERE user_id = $1'), 0);
    assert.equal(await count('SELECT count(*) AS n FROM public.erasurerequest WHERE ers_userid = $1'), 1);

    const login = await createClient(server.base).post('/api/login', { email: u.email, password: u.password });
    assert.equal(login.status, 401, 'the erased account can no longer log in');
});
