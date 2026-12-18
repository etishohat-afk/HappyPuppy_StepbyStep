'use strict';

const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const path = require('path');
const { promisify } = require('util');
const { Pool } = require('pg');

require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const scrypt = promisify(crypto.scrypt);

const SALT_BYTES = 16;  // 32 hex chars
const KEY_BYTES = 64;   // 128 hex chars -> fits varchar(128)
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;
const PASSWORD_SYMBOL_RE = /[\x21-\x2F\x3A-\x40\x5B-\x60\x7B-\x7E]/;
const DUMMY_SALT = '00000000000000000000000000000000';
const SESSION_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;
const SESSION_TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
// JWT signing secret. Set JWT_SECRET in .env. The fallback is a DEV-ONLY value for the course
// project; in production the server refuses to start without a real secret.
if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET must be set in production.');
}
const JWT_SECRET = process.env.JWT_SECRET || 'happy-puppy-dev-only-secret';
const JWT_ALGORITHM = 'HS256';
const RESET_LIFETIME_MS = 30 * 60 * 1000; // a reset link works for 30 minutes

// Prefer the configured connection URL; fall back to the standard PG* environment variables.
const pool = new Pool(process.env.DATABASE_URL
    ? { connectionString: process.env.DATABASE_URL }
    : {});

function getPasswordValidationError(password) {
    if (typeof password !== 'string'
        || password.length < MIN_PASSWORD_LENGTH
        || password.length > MAX_PASSWORD_LENGTH) {
        return 'length';
    }
    if (!/[A-Za-z]/.test(password)) return 'english';
    if (!/[0-9]/.test(password)) return 'number';
    if (!PASSWORD_SYMBOL_RE.test(password)) return 'special';
    return null;
}

function hashSessionToken(token) {
    return crypto.createHash('sha256').update(token).digest('hex');
}

// Wraps a random session id in a signed JWT: { sub: userId, jti: sessionId, exp }.
// The JWT proves who the user is; the session row in the DB lets us revoke it (logout etc.).
function signSessionJwt(userId, sessionId) {
    return jwt.sign({ sub: String(userId), jti: sessionId }, JWT_SECRET, {
        algorithm: JWT_ALGORITHM,
        expiresIn: Math.floor(SESSION_LIFETIME_MS / 1000),
    });
}

// Returns the session id inside a valid JWT, or null if it is missing, malformed, tampered with,
// signed with another key/algorithm, or expired.
function readSessionId(token) {
    if (typeof token !== 'string' || token.length === 0) return null;
    try {
        const payload = jwt.verify(token, JWT_SECRET, { algorithms: [JWT_ALGORITHM] });
        return typeof payload.jti === 'string' && SESSION_TOKEN_RE.test(payload.jti)
            ? payload.jti : null;
    } catch {
        return null;
    }
}

async function insertSession(client, userId, token) {
    const expiresAt = new Date(Date.now() + SESSION_LIFETIME_MS);
    await client.query('DELETE FROM public.app_sessions WHERE expires_at <= now()');
    await client.query(
        `INSERT INTO public.app_sessions (token_hash, user_id, expires_at)
         VALUES ($1, $2, $3)`,
        [hashSessionToken(token), userId, expiresAt]
    );
}

/** Generate a random salt and hash the password with scrypt. Returns hex strings. */
async function hashPassword(password) {
    const problem = getPasswordValidationError(password);
    if (problem) {
        throw new Error(`Password does not meet requirements: ${problem}`);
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
    name, email, password, phone = null, profile = 2, person = 3,
    consents = [], consentVersion = null,
}) {
    if (typeof name !== 'string' || name.trim() === '') {
        throw new Error('Name is required');
    }
    if (consents.length > 0 && !consentVersion) {
        throw new Error('A consent version is required when recording consents');
    }
    const { hash, salt } = await hashPassword(password);
    const sessionToken = crypto.randomBytes(32).toString('base64url');

    // The user, consents, and initial session are saved together.
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const { rows } = await client.query(
            `INSERT INTO public.users
                 (user_name, user_phone, user_email,
                  user_profile, user_person, user_password_hash, user_password_salt)
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             RETURNING user_id, user_email`,
            [name.trim(), phone, email, profile, person, hash, salt]
        );
        const user = rows[0];
        for (const consent of consents) {
            await client.query(
                `INSERT INTO public.userconsent (cns_userid, cns_type, cns_granted, cns_version)
                 VALUES ($1, $2, $3, $4)`,
                [user.user_id, consent.type, consent.granted ? 1 : 0, consentVersion]
            );
        }
        await insertSession(client, user.user_id, sessionToken);
        await client.query('COMMIT');
        return { ...user, sessionToken: signSessionJwt(user.user_id, sessionToken) };
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
    } finally {
        client.release();
    }
}

async function createSession(userId) {
    const sessionToken = crypto.randomBytes(32).toString('base64url');
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        await insertSession(client, userId, sessionToken);
        await client.query('COMMIT');
        return signSessionJwt(userId, sessionToken);
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
    } finally {
        client.release();
    }
}

async function getSessionUser(sessionToken) {
    const sessionId = readSessionId(sessionToken);
    if (!sessionId) return null;
    const { rows } = await pool.query(
        `SELECT u.user_id, u.user_name, u.user_email, u.user_phone
           FROM public.app_sessions AS s
           JOIN public.users AS u ON u.user_id = s.user_id
          WHERE s.token_hash = $1 AND s.expires_at > now()`,
        [hashSessionToken(sessionId)]
    );
    return rows[0] || null;
}

async function deleteSession(sessionToken) {
    const sessionId = readSessionId(sessionToken);
    if (!sessionId) return false;
    const { rowCount } = await pool.query(
        'DELETE FROM public.app_sessions WHERE token_hash = $1',
        [hashSessionToken(sessionId)]
    );
    return rowCount === 1;
}

/** True if an account with this email exists (case-insensitive). */
async function emailExists(email) {
    const { rowCount } = await pool.query(
        'SELECT 1 FROM public.users WHERE lower(user_email) = lower($1)',
        [email]
    );
    return rowCount > 0;
}

/** True if an account with this phone number exists. */
async function phoneExists(phone) {
    const { rowCount } = await pool.query(
        'SELECT 1 FROM public.users WHERE user_phone = $1',
        [phone]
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

/**
 * "Forgot my password", step 1. If an account with this email exists, creates a one-time reset token
 * (valid RESET_LIFETIME_MS) and returns { token, email }; otherwise returns null. Only the SHA-256 hash
 * of the token is stored. Older unused tokens of the same user are deleted, so only the newest link works.
 */
async function createPasswordReset(email) {
    const { rows } = await pool.query(
        'SELECT user_id, user_email FROM public.users WHERE lower(user_email) = lower($1)',
        [email]
    );
    const user = rows[0];
    if (!user) return null;
    const token = crypto.randomBytes(32).toString('base64url');
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        await client.query(
            'DELETE FROM public.password_resets WHERE user_id = $1 OR expires_at <= now()',
            [user.user_id]
        );
        await client.query(
            `INSERT INTO public.password_resets (token_hash, user_id, expires_at)
             VALUES ($1, $2, $3)`,
            [hashSessionToken(token), user.user_id, new Date(Date.now() + RESET_LIFETIME_MS)]
        );
        await client.query('COMMIT');
        return { token, email: user.user_email };
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
    } finally {
        client.release();
    }
}

/**
 * "Forgot my password", step 2. Sets the new password if the token is valid, unused and not expired.
 * In one transaction: the token is marked used, the password is replaced and ALL sessions of the user are
 * deleted (so anyone who was logged in with the old password is logged out). Returns true on success.
 */
async function resetPasswordWithToken(token, newPassword) {
    if (typeof token !== 'string' || !SESSION_TOKEN_RE.test(token)) return false;
    const { hash, salt } = await hashPassword(newPassword);
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        // The UPDATE ... RETURNING makes "use the token" atomic: two parallel requests can't both win.
        const used = await client.query(
            `UPDATE public.password_resets SET used_at = now()
              WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
          RETURNING user_id`,
            [hashSessionToken(token)]
        );
        if (used.rowCount !== 1) {
            await client.query('ROLLBACK');
            return false;
        }
        const userId = used.rows[0].user_id;
        await client.query(
            `UPDATE public.users
                SET user_password_hash = $1, user_password_salt = $2, user_updatedt = now()
              WHERE user_id = $3`,
            [hash, salt, userId]
        );
        await client.query('DELETE FROM public.app_sessions WHERE user_id = $1', [userId]);
        await client.query('COMMIT');
        return true;
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
    } finally {
        client.release();
    }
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
 * Updates the personal details of a user. `changes` holds only the fields to change: name, email, phone
 * and/or password (a new password is hashed here). If the password changes, every other session of the
 * user is deleted (the one in keepSessionToken stays). Returns the updated { name, email, phone }.
 * A taken email/phone raises the unique_violation error (23505), which the caller turns into a 409.
 */
async function updateUserDetails(userId, changes, keepSessionToken = null) {
    const columns = [];
    const values = [];
    const add = (column, value) => { values.push(value); columns.push(`${column} = $${values.length}`); };
    if (changes.name !== undefined) add('user_name', changes.name);
    if (changes.email !== undefined) add('user_email', changes.email);
    if (changes.phone !== undefined) add('user_phone', changes.phone);
    if (changes.password !== undefined) {
        const { hash, salt } = await hashPassword(changes.password);
        add('user_password_hash', hash);
        add('user_password_salt', salt);
    }
    values.push(userId);
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const { rows } = await client.query(
            `UPDATE public.users SET ${columns.join(', ')}, user_updatedt = now()
              WHERE user_id = $${values.length}
          RETURNING user_name, user_email, user_phone`,
            values
        );
        if (changes.password !== undefined) {
            await client.query(
                'DELETE FROM public.app_sessions WHERE user_id = $1 AND token_hash <> $2',
                [userId, hashSessionToken(readSessionId(keepSessionToken) || '')]
            );
        }
        await client.query('COMMIT');
        const row = rows[0];
        return { name: row.user_name, email: row.user_email, phone: row.user_phone };
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
    } finally {
        client.release();
    }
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
    hashPassword, verifyPassword, createUser, emailExists, phoneExists, setUserPassword, authenticate,
    eraseAccount, updateUserDetails, getPasswordValidationError, createSession, getSessionUser, deleteSession,
    createPasswordReset, resetPasswordWithToken, RESET_LIFETIME_MS, SESSION_LIFETIME_MS, pool,
};
