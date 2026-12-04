'use strict';

const crypto = require('crypto');
const path = require('path');
const { promisify } = require('util');
const { Pool } = require('pg');

require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const scrypt = promisify(crypto.scrypt);

const SALT_BYTES = 16;  // 32 hex chars
const KEY_BYTES = 64;   // 128 hex chars -> fits varchar(128)
const MIN_PASSWORD_LENGTH = 8;
const DUMMY_SALT = '00000000000000000000000000000000';

// Prefer the configured connection URL; fall back to the standard PG* environment variables.
const pool = new Pool(process.env.DATABASE_URL
    ? { connectionString: process.env.DATABASE_URL }
    : {});

/** Generate a random salt and hash the password with scrypt. Returns hex strings. */
async function hashPassword(password) {
    if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
        throw new Error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`);
    }
    const salt = crypto.randomBytes(SALT_BYTES).toString('hex');
    const derived = await scrypt(password, salt, KEY_BYTES);
    return { hash: derived.toString('hex'), salt };
}

/** Constant-time check of a password against a stored hash + salt. */
async function verifyPassword(password, hash, salt) {
    const derived = await scrypt(password, salt, KEY_BYTES);
    const stored = Buffer.from(hash, 'hex');
    return stored.length === derived.length && crypto.timingSafeEqual(stored, derived);
}

/** Hash the password and insert a new user with hash + salt (plain password is never stored). */
async function createUser({
    name, email, password, phone = null, profile = null, person = null, msg = 0,
    consents = [], consentVersion = null,
}) {
    if (typeof name !== 'string' || name.trim() === '') {
        throw new Error('Name is required');
    }
    if (consents.length > 0 && !consentVersion) {
        throw new Error('A consent version is required when recording consents');
    }
    const { hash, salt } = await hashPassword(password);

    // The user row and its consent rows are saved together: a user must never exist without them.
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const { rows } = await client.query(
            `INSERT INTO public.users
                 (user_name, user_phone, user_email, user_msg,
                  user_profile, user_person, user_password_hash, user_password_salt)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
             RETURNING user_id, user_email`,
            [name.trim(), phone, email, msg, profile, person, hash, salt]
        );
        const user = rows[0];
        for (const consent of consents) {
            await client.query(
                `INSERT INTO public.userconsent (cns_userid, cns_type, cns_granted, cns_version)
                 VALUES ($1, $2, $3, $4)`,
                [user.user_id, consent.type, consent.granted ? 1 : 0, consentVersion]
            );
        }
        await client.query('COMMIT');
        return user;
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
    } finally {
        client.release();
    }
}

/** True if an account with this email exists (case-insensitive). */
async function emailExists(email) {
    const { rowCount } = await pool.query(
        'SELECT 1 FROM public.users WHERE lower(user_email) = lower($1)',
        [email]
    );
    return rowCount > 0;
}

/** Set/replace the password of an existing user (e.g. the seeded user with no password). */
async function setUserPassword(email, password) {
    const { hash, salt } = await hashPassword(password);
    const { rowCount } = await pool.query(
        `UPDATE public.users
            SET user_password_hash = $1, user_password_salt = $2, user_updatedt = now()
          WHERE user_email = $3`,
        [hash, salt, email]
    );
    return rowCount === 1;
}

/** Returns the user row (without secrets) if email/password match, otherwise null. */
async function authenticate(email, password) {
    const { rows } = await pool.query(
        `SELECT user_id, user_email, user_password_hash, user_password_salt
           FROM public.users WHERE lower(user_email) = lower($1)`,
        [email]
    );
    const user = rows[0];
    if (!user || !user.user_password_hash || !user.user_password_salt) {
        // Spend the same time as a real check so response time doesn't reveal whether the email exists.
        await scrypt(password, DUMMY_SALT, KEY_BYTES);
        return null;
    }
    const ok = await verifyPassword(password, user.user_password_hash, user.user_password_salt);
    return ok ? { user_id: user.user_id, user_email: user.user_email } : null;
}

/**
 * Right to be forgotten (spec 7.3). Re-checks the password, then deletes the user and all of their
 * data immediately. Returns true if the account was deleted, false if the credentials are wrong.
 */
async function eraseAccount(email, password) {
    const user = await authenticate(email, password);
    if (!user) return false;
    const { rows } = await pool.query('SELECT public.erase_user($1) AS erased', [user.user_id]);
    return rows[0].erased;
}

module.exports = {
    hashPassword, verifyPassword, createUser, emailExists, setUserPassword, authenticate,
    eraseAccount, pool,
};
