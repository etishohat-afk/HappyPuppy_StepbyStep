'use strict';

// Shared helpers for the API tests (tests/api/*.test.js).
//
// IMPORTANT: requiring this file points the backend at the TEST database. It therefore must be
// required BEFORE backend/server.js or backend/passwordService.js, because passwordService
// creates its database pool from DATABASE_URL at the moment it is loaded.
const crypto = require('crypto');
const { useTestDatabase } = require('../helpers/env');
useTestDatabase();

const app = require('../../backend/server');
const { pool } = require('../../backend/passwordService');

// Name of the session cookie set by the server (same constant as in backend/server.js).
const COOKIE = 'happy_puppy_session';

// Starts the real Express app on a random free port (port 0 = "pick any free port"), so tests
// can run in parallel without clashing. server.js only listens on its own when run directly,
// so requiring it here does not start a second server.
// close() stops the server and closes the DB pool so the test process can exit.
async function startServer() {
    const server = await new Promise((resolve) => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const base = `http://127.0.0.1:${server.address().port}`;
    return {
        base,
        async close() {
            await new Promise((resolve) => server.close(resolve));
            await pool.end();
        },
    };
}

// A tiny HTTP client that behaves like a browser for our purposes: it remembers the session
// cookie from Set-Cookie headers and sends it back on the next request. One client = one
// "browser". Create two clients to simulate two different people or devices.
// Redirects are NOT followed, so tests can assert on the 302 and its Location header.
function createClient(base) {
    let token = null;
    async function request(method, url, body) {
        const headers = {};
        if (body !== undefined) headers['content-type'] = 'application/json';
        if (token) headers.cookie = `${COOKIE}=${token}`;
        const res = await fetch(base + url, {
            method,
            headers,
            redirect: 'manual',
            body: body === undefined ? undefined : JSON.stringify(body),
        });
        // Remember the session cookie. A cleared cookie arrives with an empty value -> logged out.
        for (const line of res.headers.getSetCookie()) {
            if (line.startsWith(`${COOKIE}=`)) {
                const value = line.slice(COOKIE.length + 1).split(';')[0];
                token = value || null;
            }
        }
        // Decode the bytes ourselves: res.text() silently drops a leading UTF-8 BOM, and the CSV
        // export tests need to see it (Buffer.toString keeps it as \uFEFF).
        const text = Buffer.from(await res.arrayBuffer()).toString('utf8');
        let json = null;
        try { json = JSON.parse(text); } catch { /* not JSON (for example an HTML page) */ }
        return { status: res.status, json, text, headers: res.headers };
    }
    return {
        get: (url) => request('GET', url),
        post: (url, body) => request('POST', url, body),
        put: (url, body) => request('PUT', url, body),
        delete: (url) => request('DELETE', url),
        // Tests can read or overwrite the cookie, e.g. to replay a stolen token or send garbage.
        get token() { return token; },
        set token(value) { token = value; },
    };
}

// node --test runs each test file in its own process, at the same time, against the same
// database. So uniqueness cannot come from a per-process counter or the clock: two files could
// produce the same email or phone and the second signup would get a 409. We use random numbers
// (8 digits = 100 million possibilities) and remember what this process already used.
const used = new Set();
function randomDigits() {
    let n;
    do { n = String(crypto.randomInt(0, 1e8)).padStart(8, '0'); } while (used.has(n));
    used.add(n);
    return n;
}

// Builds signup data that is valid and unique on every call. Email and phone must be unique in
// the database. Phone format is 05 + 8 digits. Pass overrides to break one field on purpose,
// e.g. newUser({ phone: '123' }). Passing { consent: undefined } removes the field.
function newUser(overrides = {}) {
    const n = randomDigits();
    return {
        name: `user${n}`,
        email: `user${n}@example.com`,
        phone: `05${n}`,
        password: 'Puppy123!',
        consent: { privacy: true, marketing: false },
        ...overrides,
    };
}

module.exports = { startServer, createClient, newUser, pool, COOKIE };
