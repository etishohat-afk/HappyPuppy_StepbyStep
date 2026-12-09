'use strict';

// UNIT TESTS for backend/passwordService.js
// -----------------------------------------
// These tests check small pieces of logic in isolation. They never open a database connection,
// so they are fast and run anywhere (`npm run test:unit`). They protect the security-critical
// password code: if someone changes the rules or the hashing by mistake, these fail first.
const test = require('node:test');
const assert = require('node:assert/strict');
const { getPasswordValidationError, hashPassword, verifyPassword } = require('../../backend/passwordService');

// passwordService creates a database connection pool when it is loaded. The pool is lazy (it only
// connects on the first query), but we close it anyway so the test process can exit cleanly.
test.after(async () => { await require('../../backend/passwordService').pool.end(); });

// A password that satisfies every rule must produce "no problem" (null).
// Rules: 8-128 characters, at least one English letter, one digit and one symbol.
test('password rules: valid password passes', () => {
    assert.equal(getPasswordValidationError('Puppy123!'), null);
});

// For each rule we send a password that breaks ONLY that rule and check the exact reason code.
// The server turns these codes into the Hebrew messages shown to the user, so the codes matter.
test('password rules: each missing requirement is reported', () => {
    assert.equal(getPasswordValidationError('Ab1!'), 'length');                  // too short (< 8)
    assert.equal(getPasswordValidationError('a'.repeat(129) + '1!'), 'length');  // too long (> 128, caps scrypt work)
    assert.equal(getPasswordValidationError(12345678), 'length');                // not a string at all
    assert.equal(getPasswordValidationError('12345678!'), 'english');            // no English letter
    assert.equal(getPasswordValidationError('Password!'), 'number');             // no digit
    assert.equal(getPasswordValidationError('Password1'), 'special');            // no symbol
});

// Hashing: the database stores only a salted hash, never the password.
// We hash the SAME password twice and verify four properties:
//   1. hash/salt have the exact hex lengths the DB columns expect (128 / 32 chars, see varchar(128)),
//   2. every call uses a fresh random salt (so two users with the same password get different hashes),
//   3. the right password verifies,
//   4. a wrong password (one character different) does not verify.
test('hashPassword: salted hash verifies, wrong password does not', async () => {
    const a = await hashPassword('Puppy123!');
    const b = await hashPassword('Puppy123!');
    assert.match(a.hash, /^[0-9a-f]{128}$/);
    assert.match(a.salt, /^[0-9a-f]{32}$/);
    assert.notEqual(a.salt, b.salt, 'each hash must use a fresh salt');
    assert.notEqual(a.hash, b.hash);
    assert.equal(await verifyPassword('Puppy123!', a.hash, a.salt), true);
    assert.equal(await verifyPassword('Puppy123?', a.hash, a.salt), false);
});

// hashPassword is the last line of defence: even if a caller forgets to validate, a weak
// password must never be hashed and stored.
test('hashPassword: rejects a weak password', async () => {
    await assert.rejects(hashPassword('short'), /does not meet requirements/);
});
