'use strict';

const path = require('path');
const express = require('express');
const {
    createUser, emailExists, authenticate, eraseAccount,
} = require('./passwordService');

const ROOT = path.join(__dirname, '..');
const app = express();

app.disable('x-powered-by');
app.use(express.json({ limit: '10kb' }));

// Serve only the site files. The project root also holds database_backup.sql, backend/ and docs/,
// which must never be public, so there is no blanket express.static(ROOT).
for (const file of ['index.html', 'index.css', 'index.js', 'Puf1.png']) {
    app.get(file === 'index.html' ? ['/', '/index.html'] : `/${file}`, (req, res) => {
        res.sendFile(path.join(ROOT, file));
    });
}

// Same rules as the form in index.js, enforced again here because the browser can't be trusted.
const NAME_RE = /^[א-ת]+( [א-ת]+)*$/;
const EMAIL_RE = /^[^\s@]+@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,}|xn--[a-z0-9-]{2,})$/i;
const MAX_NAME = 50;   // users.user_name varchar(50)
const MAX_EMAIL = 50;  // users.user_email varchar(50)
const MIN_PASSWORD = 8;
const MAX_PASSWORD = 128; // caps scrypt work per request
// Version of the consent text shown at signup. Bump it when the wording changes and keep the old text.
const CONSENT_VERSION = 'v1';

const isString = (v) => typeof v === 'string';

function validateEmailAndPassword(email, password) {
    if (!isString(email) || !email || email.length > MAX_EMAIL || !EMAIL_RE.test(email)) {
        return 'כתובת הדוא״ל אינה תקינה.';
    }
    if (!isString(password) || password.length < MIN_PASSWORD || password.length > MAX_PASSWORD) {
        return `הסיסמה צריכה להכיל בין ${MIN_PASSWORD} ל-${MAX_PASSWORD} תווים.`;
    }
    return null;
}

app.post('/api/signup', async (req, res, next) => {
    try {
        const { name, email, password, consent } = req.body || {};
        const cleanName = isString(name) ? name.trim() : '';
        if (!cleanName || cleanName.length > MAX_NAME || !NAME_RE.test(cleanName)) {
            return res.status(400).json({ error: 'יש להזין שם בעברית בלבד (עד 50 תווים).' });
        }
        const problem = validateEmailAndPassword(email, password);
        if (problem) return res.status(400).json({ error: problem });

        // Spec 7.3: explicit consent to data collection is required; notifications are optional.
        if (!consent || typeof consent !== 'object' || consent.data_collection !== true) {
            return res.status(400).json({ error: 'כדי ליצור חשבון יש לאשר את איסוף ועיבוד המידע.' });
        }
        const wantsNotifications = consent.notifications === true;

        const cleanEmail = email.trim().toLowerCase();
        if (await emailExists(cleanEmail)) {
            return res.status(409).json({ error: 'כתובת הדוא״ל כבר רשומה.' });
        }
        await createUser({
            name: cleanName,
            email: cleanEmail,
            password,
            msg: wantsNotifications ? 1 : 0,
            consents: [
                { type: 'data_collection', granted: true },
                { type: 'notifications', granted: wantsNotifications },
            ],
            consentVersion: CONSENT_VERSION,
        });
        res.status(201).json({ ok: true });
    } catch (err) {
        // 23505 = unique_violation: two signups with the same email raced past the check above.
        if (err && err.code === '23505') {
            return res.status(409).json({ error: 'כתובת הדוא״ל כבר רשומה.' });
        }
        next(err);
    }
});

app.post('/api/login', async (req, res, next) => {
    try {
        const { email, password } = req.body || {};
        if (!isString(email) || !isString(password) || email.length > MAX_EMAIL || password.length > MAX_PASSWORD) {
            return res.status(401).json({ error: 'הדוא״ל או הסיסמה שגויים.' });
        }
        // Sessions are not implemented: this only checks the credentials, nothing is remembered afterwards.
        const user = await authenticate(email.trim(), password);
        if (!user) return res.status(401).json({ error: 'הדוא״ל או הסיסמה שגויים.' });
        res.json({ ok: true });
    } catch (err) {
        next(err);
    }
});

// Right to be forgotten (spec 7.3). The account and all of its data are deleted immediately and can't be
// restored. Sessions don't exist yet, so the password is sent again with this request: it proves the
// caller owns the account. The page shows a "delete forever" warning before it calls this endpoint.
app.post('/api/delete-account', async (req, res, next) => {
    try {
        const { email, password } = req.body || {};
        if (!isString(email) || !isString(password) || email.length > MAX_EMAIL || password.length > MAX_PASSWORD) {
            return res.status(401).json({ error: 'הדוא״ל או הסיסמה שגויים.' });
        }
        const erased = await eraseAccount(email.trim(), password);
        if (!erased) return res.status(401).json({ error: 'הדוא״ל או הסיסמה שגויים.' });
        res.json({ ok: true });
    } catch (err) {
        next(err);
    }
});

// Malformed JSON and other errors: never leak internals to the client.
app.use((err, req, res, next) => {
    if (err && err.type === 'entity.parse.failed') {
        return res.status(400).json({ error: 'בקשה לא תקינה.' });
    }
    console.error(err);
    res.status(500).json({ error: 'אירעה שגיאה בשרת. נסו שוב מאוחר יותר.' });
});

if (require.main === module) {
    const port = Number(process.env.PORT) || 5500;
    app.listen(port, () => console.log(`HappyPuppy server on http://localhost:${port}`));
}

module.exports = app;
