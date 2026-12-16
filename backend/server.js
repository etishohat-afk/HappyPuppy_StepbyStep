'use strict';

const path = require('path');
const express = require('express');
const {
    createUser, emailExists, phoneExists, authenticate, eraseAccount, updateUserDetails, getPasswordValidationError,
    createSession, getSessionUser, deleteSession, createPasswordReset, resetPasswordWithToken,
    SESSION_LIFETIME_MS, pool,
} = require('./passwordService');
const { sendResetLink, logNoAccount } = require('./mailer');
const { getAIReply } = require('./aiService');
const { toCsv } = require('./csv');
const {
    hasAIConsent, recordAIConsent, listConversations, getConversation, getRecentMessages, saveExchange,
} = require('./aiChatStore');

const ROOT = path.join(__dirname, '..');
const app = express();

app.disable('x-powered-by');
app.use(express.json({ limit: '40kb' }));

const SESSION_COOKIE = 'happy_puppy_session';
const sessionCookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
};

function getSessionToken(req) {
    const cookiePrefix = `${SESSION_COOKIE}=`;
    const cookie = (req.headers.cookie || '')
        .split(';')
        .map((part) => part.trim())
        .find((part) => part.startsWith(cookiePrefix));
    return cookie ? cookie.slice(cookiePrefix.length) : null;
}

function setSessionCookie(res, token) {
    res.cookie(SESSION_COOKIE, token, {
        ...sessionCookieOptions,
        maxAge: SESSION_LIFETIME_MS,
    });
}

function clearSessionCookie(res) {
    res.clearCookie(SESSION_COOKIE, sessionCookieOptions);
}

// Serve only the site files. The project root also holds database_backup.sql, backend/ and docs/,
// which must never be public, so there is no blanket express.static(ROOT).
for (const file of ['index.css', 'index.js', 'app.js', 'checklist.js', 'journal.js', 'reminders.js', 'reminder-notifications.js', 'unsaved-changes.js', 'ai-chat.js', 'reset-password.js', 'Puf1.png', 'Puf1-cartoon.svg', 'Puf2.jpeg', 'AI_dog.jpg']) {
    app.get(`/${file}`, (req, res) => res.sendFile(path.join(ROOT, file)));
}

app.get(['/', '/index.html'], async (req, res, next) => {
    try {
        if (await getSessionUser(getSessionToken(req))) {
            return res.redirect('/app');
        }
        res.sendFile(path.join(ROOT, 'index.html'));
    } catch (err) {
        next(err);
    }
});

// The reset link lands here. The token is in the URL, so the page must not leak it to other sites
// (no Referer header) or be cached.
app.get('/reset-password', (req, res) => {
    res.set('Referrer-Policy', 'no-referrer');
    res.set('Cache-Control', 'no-store');
    res.sendFile(path.join(ROOT, 'reset-password.html'));
});

app.get('/app', async (req, res, next) => {
    try {
        const token = getSessionToken(req);
        if (!await getSessionUser(token)) {
            if (token) clearSessionCookie(res);
            return res.redirect('/');
        }
        res.set('Cache-Control', 'no-store');
        res.sendFile(path.join(ROOT, 'app.html'));
    } catch (err) {
        next(err);
    }
});

app.get('/app/actions', async (req, res, next) => {
    try {
        const token = getSessionToken(req);
        if (!await getSessionUser(token)) {
            if (token) clearSessionCookie(res);
            return res.redirect('/');
        }
        res.set('Cache-Control', 'no-store');
        res.sendFile(path.join(ROOT, 'checklist.html'));
    } catch (err) {
        next(err);
    }
});

app.get('/app/reminders', async (req, res, next) => {
    try {
        const token = getSessionToken(req);
        if (!await getSessionUser(token)) {
            if (token) clearSessionCookie(res);
            return res.redirect('/');
        }
        res.set('Cache-Control', 'no-store');
        res.sendFile(path.join(ROOT, 'reminders.html'));
    } catch (err) {
        next(err);
    }
});

// The dog journal screen (view the last week / month / year and download it as CSV).
app.get('/app/journal', async (req, res, next) => {
    try {
        const token = getSessionToken(req);
        if (!await getSessionUser(token)) {
            if (token) clearSessionCookie(res);
            return res.redirect('/');
        }
        res.set('Cache-Control', 'no-store');
        res.sendFile(path.join(ROOT, 'journal.html'));
    } catch (err) {
        next(err);
    }
});

// Same rules as the form in index.js, enforced again here because the browser can't be trusted.
const NAME_RE = /^\S+$/;
const EMAIL_RE = /^[^\s@]+@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,}|xn--[a-z0-9-]{2,})$/i;
const PHONE_RE = /^05\d{8}$/; // Israeli mobile, 10 digits (users.user_phone varchar(10))
const MAX_NAME = 50;   // users.user_name varchar(50)
const MAX_EMAIL = 50;  // users.user_email varchar(50)
const MIN_PASSWORD = 8;
const MAX_PASSWORD = 128; // caps scrypt work per request
// Version of the consent text shown at signup. Bump it when the wording changes and keep the old text.
const CONSENT_VERSION = 'v1';
const MAX_AI_MESSAGE_LENGTH = 2000;
const AI_RATE_WINDOW_MS = 15 * 60 * 1000;
const AI_DEFAULT_MAX_REQUESTS_PER_WINDOW = 20;
const AI_MAX_RATE_LIMIT_KEYS = 5000;
const aiRateLimits = new Map();

const isString = (v) => typeof v === 'string';

function getDailyDoseCount(frequency) {
    return Number.isSafeInteger(frequency) && frequency > 0 ? frequency : null;
}

// Conversation ids are positive integers that fit the integer column; anything else gives null.
function parseConversationId(value) {
    const id = typeof value === 'string' && /^\d{1,9}$/.test(value) ? Number(value) : value;
    return Number.isInteger(id) && id > 0 && id <= 2147483647 ? id : null;
}

// Requests allowed per IP in one window. Optional env var AI_RATE_LIMIT_MAX overrides the default of 20
// (the tests raise it so many AI tests can share one server process). Anything that is not a
// positive whole number is ignored, so a typo can never switch the limit off.
// It is read on every request, so it can be changed while the server is running.
function getAIMaxRequestsPerWindow() {
    const configured = process.env.AI_RATE_LIMIT_MAX;
    return /^[1-9]\d{0,8}$/.test(configured || '') ? Number(configured) : AI_DEFAULT_MAX_REQUESTS_PER_WINDOW;
}

function limitAIRequests(req, res, next) {
    const now = Date.now();
    const clientKey = req.ip;
    let rateLimit = aiRateLimits.get(clientKey);
    if (!rateLimit || rateLimit.expiresAt <= now) {
        if (aiRateLimits.size >= AI_MAX_RATE_LIMIT_KEYS && !rateLimit) {
            for (const [key, entry] of aiRateLimits) {
                if (entry.expiresAt <= now) aiRateLimits.delete(key);
            }
            if (aiRateLimits.size >= AI_MAX_RATE_LIMIT_KEYS) {
                return res.status(429).json({ error: 'הצ׳אט עמוס כרגע. נסו שוב מאוחר יותר.' });
            }
        }
        rateLimit = { count: 0, expiresAt: now + AI_RATE_WINDOW_MS };
        aiRateLimits.set(clientKey, rateLimit);
    }
    if (rateLimit.count >= getAIMaxRequestsPerWindow()) {
        return res.status(429).json({ error: 'שלחתם הרבה שאלות בזמן קצר. נסו שוב בעוד כמה דקות.' });
    }
    rateLimit.count += 1;
    next();
}

function validateEmailAndPassword(email, password) {
    if (!isString(email) || !email || email.length > MAX_EMAIL || !EMAIL_RE.test(email)) {
        return 'כתובת הדוא״ל אינה תקינה.';
    }
    return getPasswordErrorMessage(getPasswordValidationError(password));
}

function getPasswordErrorMessage(passwordProblem) {
    if (passwordProblem === 'length') {
        return `הסיסמה צריכה להכיל בין ${MIN_PASSWORD} ל-${MAX_PASSWORD} תווים.`;
    }
    if (passwordProblem === 'english') return 'הסיסמה חייבת לכלול לפחות אות אחת באנגלית.';
    if (passwordProblem === 'number') return 'הסיסמה חייבת לכלול לפחות מספר אחד.';
    if (passwordProblem === 'special') return 'הסיסמה חייבת לכלול לפחות סימן מיוחד אחד.';
    return null;
}

app.get('/api/me', async (req, res, next) => {
    try {
        const token = getSessionToken(req);
        const user = await getSessionUser(token);
        res.set('Cache-Control', 'no-store');
        if (!user) {
            if (token) clearSessionCookie(res);
            return res.status(401).json({ error: 'יש להתחבר כדי להמשיך.' });
        }
        res.json({ user: { name: user.user_name, email: user.user_email, phone: user.user_phone } });
    } catch (err) {
        next(err);
    }
});

// Update the personal details (name, email, phone, optionally a new password). The fields are sent as
// strings; only fields that differ from the stored value are changed. Changing the email or the password
// needs the current password again, so someone at an unlocked screen can't take over the account.
app.put('/api/me', async (req, res, next) => {
    try {
        const token = getSessionToken(req);
        const user = await getSessionUser(token);
        res.set('Cache-Control', 'no-store');
        if (!user) {
            if (token) clearSessionCookie(res);
            return res.status(401).json({ error: 'יש להתחבר כדי להמשיך.' });
        }
        const { name, email, phone, newPassword, currentPassword } = req.body || {};

        if (!isString(name) || !name || name.length > MAX_NAME || !NAME_RE.test(name)) {
            return res.status(400).json({ error: 'יש להזין שם משתמש ללא רווחים ועד 50 תווים.' });
        }
        if (!isString(email) || !email.trim() || email.trim().length > MAX_EMAIL || !EMAIL_RE.test(email.trim())) {
            return res.status(400).json({ error: 'כתובת הדוא״ל אינה תקינה.' });
        }
        if (!isString(phone) || !PHONE_RE.test(phone)) {
            return res.status(400).json({ error: 'יש להזין מספר טלפון נייד תקין (10 ספרות, למשל 0501234567).' });
        }
        const wantsNewPassword = newPassword !== undefined && newPassword !== null && newPassword !== '';
        if (wantsNewPassword) {
            const passwordError = isString(newPassword)
                ? getPasswordErrorMessage(getPasswordValidationError(newPassword))
                : 'הסיסמה החדשה אינה תקינה.';
            if (passwordError) return res.status(400).json({ error: passwordError });
        }

        const cleanEmail = email.trim().toLowerCase();
        const changes = {};
        if (name !== user.user_name) changes.name = name;
        if (cleanEmail !== user.user_email.toLowerCase()) changes.email = cleanEmail;
        if (phone !== user.user_phone) changes.phone = phone;
        if (wantsNewPassword) changes.password = newPassword;

        if (changes.email !== undefined || changes.password !== undefined) {
            if (!isString(currentPassword) || currentPassword.length > MAX_PASSWORD
                || !(await authenticate(user.user_email, currentPassword))) {
                return res.status(403).json({ error: 'לשינוי הדוא״ל או הסיסמה יש להזין את הסיסמה הנוכחית הנכונה.' });
            }
        }

        if (Object.keys(changes).length === 0) {
            return res.json({ ok: true, user: { name: user.user_name, email: user.user_email, phone: user.user_phone } });
        }
        res.json({ ok: true, user: await updateUserDetails(user.user_id, changes, token) });
    } catch (err) {
        if (err && err.code === '23505') {
            const phoneTaken = err.constraint === 'users_user_phone_key';
            return res.status(409).json({ error: phoneTaken ? 'מספר הטלפון כבר רשום.' : 'כתובת הדוא״ל כבר רשומה.' });
        }
        next(err);
    }
});

// Returns the signed-in user, or answers 401 and returns null.
async function requireAIUser(req, res) {
    const token = getSessionToken(req);
    const user = await getSessionUser(token);
    if (!user) {
        if (token) clearSessionCookie(res);
        res.status(401).json({ error: 'יש להתחבר כדי להשתמש בצ׳אט.' });
        return null;
    }
    res.set('Cache-Control', 'no-store');
    return user;
}

// Has the user already agreed to send chat questions to the AI provider? (asked once, at first use)
app.get('/api/ai/consent', async (req, res, next) => {
    try {
        const user = await requireAIUser(req, res);
        if (!user) return;
        res.json({ granted: await hasAIConsent(user.user_id) });
    } catch (err) {
        next(err);
    }
});

app.post('/api/ai/consent', async (req, res, next) => {
    try {
        const user = await requireAIUser(req, res);
        if (!user) return;
        await recordAIConsent(user.user_id);
        res.status(201).json({ granted: true });
    } catch (err) {
        next(err);
    }
});

app.get('/api/ai/conversations', async (req, res, next) => {
    try {
        const user = await requireAIUser(req, res);
        if (!user) return;
        res.json({ conversations: await listConversations(user.user_id) });
    } catch (err) {
        next(err);
    }
});

// Unknown and other users' conversations both return 404.
app.get('/api/ai/conversations/:conversationId', async (req, res, next) => {
    try {
        const user = await requireAIUser(req, res);
        if (!user) return;
        const conversationId = parseConversationId(req.params.conversationId);
        const conversation = conversationId && await getConversation(user.user_id, conversationId);
        if (!conversation) return res.status(404).json({ error: 'השיחה לא נמצאה.' });
        res.json(conversation);
    } catch (err) {
        next(err);
    }
});

// Body: { message, conversationId? }. Without conversationId a new conversation is started.
// The history sent to the AI is read from the database (last few messages only), not from the browser.
app.post('/api/ai/chat', limitAIRequests, async (req, res, next) => {
    let user;
    try {
        user = await requireAIUser(req, res);
    } catch (error) {
        return next(error);
    }
    if (!user) return;

    const { message, conversationId: rawConversationId } = req.body || {};
    const question = isString(message) ? message.trim() : '';
    if (!question || question.length > MAX_AI_MESSAGE_LENGTH) {
        return res.status(400).json({ error: 'ההודעה צריכה להכיל עד 2,000 תווים.' });
    }

    try {
        if (!await hasAIConsent(user.user_id)) {
            return res.status(403).json({ error: 'יש לאשר את השימוש בצ׳אט לפני שמתחילים.' });
        }
        let conversationId = null;
        let history = [];
        if (rawConversationId !== undefined && rawConversationId !== null) {
            conversationId = parseConversationId(rawConversationId);
            if (!conversationId || !await getConversation(user.user_id, conversationId)) {
                return res.status(404).json({ error: 'השיחה לא נמצאה.' });
            }
            history = await getRecentMessages(conversationId);
        }
        const answer = await getAIReply([...history, { role: 'user', content: question }]);
        const savedId = await saveExchange(user.user_id, conversationId, question, answer);
        res.json({ answer, conversationId: savedId });
    } catch (error) {
        if (error.code === 'AI_NOT_CONFIGURED') {
            return res.status(503).json({ error: 'הצ׳אט עדיין לא הוגדר. פנו למנהל/ת המערכת.' });
        }
        if (error.code === 'AI_TIMEOUT') {
            return res.status(504).json({ error: 'התגובה מתעכבת. נסו שוב בעוד רגע.' });
        }
        if (error.code === 'AI_PROVIDER_RATE_LIMIT') {
            return res.status(503).json({ error: 'שירות ה-AI עמוס כרגע. נסו שוב בעוד כמה דקות.' });
        }
        if (error.code === 'AI_AUTH_ERROR') {
            console.error('AI chat provider authentication failed');
            return res.status(503).json({ error: 'הגדרת שירות ה-AI אינה תקינה. פנו למנהל/ת המערכת.' });
        }
        if (typeof error.code === 'string' && error.code.startsWith('AI_')) {
            console.error('AI chat provider error:', error.code);
            return res.status(502).json({ error: 'לא ניתן לקבל תשובה כרגע. נסו שוב מאוחר יותר.' });
        }
        return next(error);
    }
});

app.get('/api/dogs/params', async (req, res, next) => {
    try {
        const token = getSessionToken(req);
        const user = await getSessionUser(token);
        res.set('Cache-Control', 'no-store');
        if (!user) {
            if (token) clearSessionCookie(res);
            return res.status(401).json({ error: 'יש להתחבר כדי להמשיך.' });
        }
        const { rows } = await pool.query(
            `SELECT doprm_id AS id, doprm_type AS type, doprm_subtype AS subtype
               FROM public.dogsparams
              ORDER BY doprm_type, doprm_subtype NULLS FIRST, doprm_id`
        );
        res.json({ breeds: rows });
    } catch (err) {
        next(err);
    }
});

// Dog sharing: who may use a dog. The owner is dogs.dog_owner; other people get a row in
// public.dogaccess with the role 'coowner' (a second owner) or 'sitter'. dogRoleSql() is an SQL
// expression that gives the role of the user (query parameter number `param`) for the dog row
// `alias`: 'owner', a dogaccess role, or NULL when the user has no access. Use `... IS NOT NULL`
// as the "may use this dog" condition. Edit and share routes need a manager: `... IN MANAGER_ROLES`.
const MANAGER_ROLES = "('owner', 'coowner')";
function dogRoleSql(alias, param) {
    return `(CASE WHEN ${alias}.dog_owner = $${param} THEN 'owner'
                  ELSE (SELECT a.dogacc_role FROM public.dogaccess AS a
                         WHERE a.dogacc_dogid = ${alias}.dog_id AND a.dogacc_userid = $${param})
             END)`;
}

app.get('/api/dogs', async (req, res, next) => {
    try {
        const token = getSessionToken(req);
        const user = await getSessionUser(token);
        res.set('Cache-Control', 'no-store');
        if (!user) {
            if (token) clearSessionCookie(res);
            return res.status(401).json({ error: 'יש להתחבר כדי להמשיך.' });
        }

        // Own dogs and dogs shared with the user; `role` tells the page what the user may do.
        const { rows } = await pool.query(
            `SELECT d.dog_id AS id, d.dog_name AS name, ${dogRoleSql('d', 1)} AS role
               FROM public.dogs AS d
              WHERE ${dogRoleSql('d', 1)} IS NOT NULL
              ORDER BY d.dog_name, d.dog_id`,
            [user.user_id]
        );
        res.json({ dogs: rows });
    } catch (err) {
        next(err);
    }
});

app.get('/api/dogs/:dogId/profile', async (req, res, next) => {
    try {
        const user = await getSessionUser(getSessionToken(req));
        res.set('Cache-Control', 'no-store');
        if (!user) {
            if (getSessionToken(req)) clearSessionCookie(res);
            return res.status(401).json({ error: 'יש להתחבר כדי להמשיך.' });
        }

        const dogId = Number(req.params.dogId);
        if (!Number.isSafeInteger(dogId) || dogId < 1) {
            return res.status(400).json({ error: 'מזהה הכלב אינו תקין.' });
        }
        const { rows } = await pool.query(
            `SELECT d.dog_id AS id, d.dog_name AS name, d.dog_type AS "typeId",
                    p.doprm_type AS type, d.dog_weight::text AS weight,
                    d.dog_birthdate::text AS birthdate, d.dog_isfirst = 1 AS "isFirst",
                    d.dog_isspecialneeds = 1 AS "hasSpecialNeeds",
                    d.dog_activitylevel AS "activityLevel", d.dog_ismale = 1 AS "isMale",
                    d.dog_isspayed = 1 AS "isSpayed",
                    d.dog_updatedt AT TIME ZONE current_setting('TIMEZONE') AS "updatedAt",
                    updater.user_name AS "updatedByName"
               FROM public.dogs AS d
               JOIN public.dogsparams AS p ON p.doprm_id = d.dog_type
               LEFT JOIN public.users AS updater ON updater.user_id = d.dog_updatedby
              WHERE d.dog_id = $1 AND ${dogRoleSql('d', 2)} IN ${MANAGER_ROLES}`,
            [dogId, user.user_id]
        );
        if (rows.length === 0) {
            return res.status(404).json({ error: 'לא נמצא כלב בחשבון הזה.' });
        }
        const { rows: medications } = await pool.query(
            `SELECT dogmed_medication AS name, dogmed_frequency AS frequency,
                    dogmed_dosage::text AS dosage, dogmed_unit AS unit,
                    COALESCE(dogmed_notes, '') AS notes
               FROM public.dogmedications
              WHERE dogmed_dogid = $1 AND dogmed_enddt IS NULL
                AND (dogmed_startdt IS NULL OR dogmed_startdt <= current_date)
              ORDER BY dogmed_id
              LIMIT 1`,
            [dogId]
        );
        const medication = medications[0] || null;
        if (medication) {
            const parsedFrequency = getDailyDoseCount(medication.frequency);
            medication.frequency = parsedFrequency ? String(parsedFrequency) : '';
        }
        res.json({ dog: { ...rows[0], medication } });
    } catch (err) {
        next(err);
    }
});

// Dog journal (spec 5.3.2 journal, 5.3.5 period filter, 5.3.6 export).
// The filtering is done by the SQL function dogjournal_period(). The two routes below (the
// on-screen list as JSON and the CSV download) share loadJournal(), which checks who is asking.
const JOURNAL_PERIODS = ['week', 'month', 'year'];
const JOURNAL_SOURCE_LABELS = { activity: 'פעילות', weight: 'שקילה', medication: 'תרופה' };

// Sends the error response itself and returns null when the request is not allowed or not valid
// (401 not logged in, 400 bad dog id or period, 404 not this user's dog). Otherwise returns
// { dogId, period, dogName, entries } with the entries newest first.
async function loadJournal(req, res) {
    const user = await getSessionUser(getSessionToken(req));
    res.set('Cache-Control', 'no-store');
    if (!user) {
        if (getSessionToken(req)) clearSessionCookie(res);
        res.status(401).json({ error: 'יש להתחבר כדי להמשיך.' });
        return null;
    }

    const dogId = Number(req.params.dogId);
    if (!Number.isSafeInteger(dogId) || dogId < 1) {
        res.status(400).json({ error: 'מזהה הכלב אינו תקין.' });
        return null;
    }
    const period = req.query.period;
    if (!JOURNAL_PERIODS.includes(period)) {
        res.status(400).json({ error: 'התקופה אינה תקינה. יש לבחור שבוע, חודש או שנה.' });
        return null;
    }

    const dogResult = await pool.query(
        `SELECT d.dog_name, ${dogRoleSql('d', 2)} AS role FROM public.dogs AS d
          WHERE d.dog_id = $1 AND ${dogRoleSql('d', 2)} IS NOT NULL`,
        [dogId, user.user_id]
    );
    if (dogResult.rows.length === 0) {
        res.status(404).json({ error: 'לא נמצא כלב בחשבון הזה.' });
        return null;
    }

    const { rows } = await pool.query(
        `SELECT to_char(dj_date, 'YYYY-MM-DD HH24:MI') AS date, dj_source, dj_event, dj_detail
           FROM public.dogjournal_period($1, $2)`,
        [dogId, period]
    );
    const entries = rows.map((row) => ({
        date: row.date,
        source: row.dj_source,
        type: JOURNAL_SOURCE_LABELS[row.dj_source] || row.dj_source,
        event: row.dj_event,
        detail: row.dj_detail,
    }));
    return { dogId, period, dogName: dogResult.rows[0].dog_name, role: dogResult.rows[0].role, entries };
}

app.get('/api/dogs/:dogId/journal', async (req, res, next) => {
    try {
        const journal = await loadJournal(req, res);
        if (!journal) return;
        res.json({
            dog: { id: journal.dogId, name: journal.dogName, role: journal.role },
            period: journal.period,
            entries: journal.entries,
        });
    } catch (err) {
        next(err);
    }
});

app.get('/api/dogs/:dogId/journal/export', async (req, res, next) => {
    try {
        const journal = await loadJournal(req, res);
        if (!journal) return;
        const csv = toCsv(['תאריך', 'סוג', 'אירוע', 'פרטים'],
            journal.entries.map((e) => [e.date, e.type, e.event, e.detail]));
        res.set('Content-Type', 'text/csv; charset=utf-8');
        res.set('Content-Disposition', `attachment; filename="journal-${journal.dogId}-${journal.period}.csv"`);
        res.send(csv);
    } catch (err) {
        next(err);
    }
});

app.get('/api/dogs/:dogId/program', async (req, res, next) => {
    try {
        const token = getSessionToken(req);
        const user = await getSessionUser(token);
        res.set('Cache-Control', 'no-store');
        if (!user) {
            if (token) clearSessionCookie(res);
            return res.status(401).json({ error: 'יש להתחבר כדי להמשיך.' });
        }

        const dogId = Number(req.params.dogId);
        if (!Number.isSafeInteger(dogId) || dogId < 1) {
            return res.status(400).json({ error: 'מזהה הכלב אינו תקין.' });
        }

        const { rows: dogRows } = await pool.query(
            `SELECT d.dog_id AS id, d.dog_name AS name, d.dog_weight::text AS weight,
                    d.dog_activitylevel AS activity_level, d.dog_isfirst AS is_first,
                d.dog_ismale AS is_male, d.dog_isspayed AS is_spayed, p.doprm_type AS type,
                    p.doprm_subtype AS subtype, s.age_months, s.age_level,
                    s.age_name, s.weight_level, f.forec_recommend AS food_and_feeding,
                    ${dogRoleSql('d', 2)} AS role
               FROM public.dogs AS d
               JOIN public.dogsparams AS p ON p.doprm_id = d.dog_type
               JOIN public.dogstatus AS s ON s.dog_id = d.dog_id
               LEFT JOIN public.foodrecommendation AS f
                 ON f.forec_agelevel = s.age_level AND f.forec_weightlevel = s.weight_level
              WHERE d.dog_id = $1 AND ${dogRoleSql('d', 2)} IS NOT NULL`,
            [dogId, user.user_id]
        );
        if (dogRows.length === 0) {
            return res.status(404).json({ error: 'לא נמצאה תוכנית לכלב הזה.' });
        }

        const dog = dogRows[0];
        const [activitiesResult, trainingResult, latestUpdateResult] = await Promise.all([
            pool.query(
                `SELECT a.dact_id AS id, a.dact_name AS name, t.acttype_name AS type
                   FROM public.dailyactivity AS a
                   JOIN public.activitytype AS t ON t.acttype_id = a.dact_type
                  WHERE a.dact_activitylevel = $1
                  ORDER BY a.dact_id`,
                [dog.activity_level]
            ),
            pool.query(
                `SELECT t.trn_id AS id, t.trn_level AS level,
                        t.trn_name AS name, t.trn_description AS description
                   FROM public.training AS t
                  WHERE NOT EXISTS (
                        SELECT 1
                          FROM public.dogtraining AS x
                         WHERE x.dtrn_trainingid = t.trn_id AND x.dtrn_dogid = $1
                  )
                  ORDER BY t.trn_level, t.trn_id`,
                [dog.id]
            ),
            pool.query(
                `SELECT max(updated_at) AS updated_at
                   FROM (
                       SELECT max(actlog_date) AT TIME ZONE current_setting('TIMEZONE') AS updated_at
                         FROM public.dogactivitylog
                        WHERE actlog_dogid = $1
                          AND (actlog_dailyid IS NOT NULL
                               OR actlog_notes ~ '^האכלה [1-5]$'
                               OR actlog_notes = 'תור לוטרינר')
                       UNION ALL
                       SELECT max(dtrnlog_savedt) AS updated_at
                         FROM public.dogtraininglog
                        WHERE dtrnlog_dogid = $1
                       UNION ALL
                       SELECT max(l.medlog_givendt) AT TIME ZONE current_setting('TIMEZONE') AS updated_at
                         FROM public.dogmedicationlog AS l
                         JOIN public.dogmedications AS m ON m.dogmed_id = l.medlog_medid
                        WHERE m.dogmed_dogid = $1
                   ) AS updates`,
                [dog.id]
            ),
        ]);

        res.json({
            dog,
            activities: activitiesResult.rows,
            training: trainingResult.rows,
            lastUpdated: latestUpdateResult.rows[0].updated_at
                ? new Date(latestUpdateResult.rows[0].updated_at).toISOString()
                : null,
        });
    } catch (err) {
        next(err);
    }
});

app.get('/api/dogs/:dogId/checklist', async (req, res, next) => {
    try {
        const user = await getSessionUser(getSessionToken(req));
        res.set('Cache-Control', 'no-store');
        if (!user) {
            if (getSessionToken(req)) clearSessionCookie(res);
            return res.status(401).json({ error: 'יש להתחבר כדי להמשיך.' });
        }

        const dogId = Number(req.params.dogId);
        if (!Number.isSafeInteger(dogId) || dogId < 1) {
            return res.status(400).json({ error: 'מזהה הכלב אינו תקין.' });
        }

        const { rows: dogs } = await pool.query(
            `SELECT d.dog_id AS id, d.dog_name AS name, d.dog_activitylevel AS activity_level,
                    u.user_name AS "ownerName", ${dogRoleSql('d', 2)} AS role
               FROM public.dogs AS d
               JOIN public.users AS u ON u.user_id = d.dog_owner
              WHERE d.dog_id = $1 AND ${dogRoleSql('d', 2)} IS NOT NULL`,
            [dogId, user.user_id]
        );
        if (dogs.length === 0) {
            return res.status(404).json({ error: 'לא נמצא כלב בחשבון הזה.' });
        }
        const dog = dogs[0];

        const [activitiesResult, trainingResult, medicationResult, activityStateResult,
            trainingStateResult, medicationStateResult, feedingStateResult, latestActivityResult,
            latestTrainingResult, latestMedicationResult] = await Promise.all([
            pool.query(
                `SELECT a.dact_id AS id, a.dact_name AS name
                   FROM public.dailyactivity AS a
                  WHERE a.dact_activitylevel = $1
                  ORDER BY a.dact_id`,
                [dog.activity_level]
            ),
            pool.query(
                `SELECT t.trn_id AS id, t.trn_level AS level,
                        t.trn_name AS name, t.trn_description AS description
                   FROM public.training AS t
                  WHERE NOT EXISTS (
                        SELECT 1
                          FROM public.dogtraining AS x
                         WHERE x.dtrn_trainingid = t.trn_id AND x.dtrn_dogid = $1
                  )
                    OR EXISTS (
                        SELECT 1
                          FROM public.dogtraininglog AS l
                         WHERE l.dtrnlog_trainingid = t.trn_id
                           AND l.dtrnlog_dogid = $1
                           AND l.dtrnlog_completed = 1
                           AND l.dtrnlog_date = current_date
                  )
                  ORDER BY t.trn_level, t.trn_id`,
                [dog.id]
            ),
            pool.query(
                `SELECT dogmed_id AS id, dogmed_medication AS name,
                        dogmed_dosage::text AS dosage, dogmed_unit AS unit,
                        dogmed_frequency AS frequency
                   FROM public.dogmedications
                  WHERE dogmed_dogid = $1
                    AND (dogmed_startdt IS NULL OR dogmed_startdt <= current_date)
                    AND (dogmed_enddt IS NULL OR dogmed_enddt >= current_date)
                  ORDER BY dogmed_id`,
                [dog.id]
            ),
            pool.query(
                `SELECT DISTINCT ON (actlog_dailyid)
                        actlog_dailyid AS id, actlog_completed AS completed
                   FROM public.dogactivitylog
                  WHERE actlog_dogid = $1 AND actlog_dailyid IS NOT NULL
                    AND actlog_date::date = current_date
                  ORDER BY actlog_dailyid, actlog_date DESC, actlog_id DESC`,
                [dog.id]
            ),
            pool.query(
                `SELECT dtrnlog_trainingid AS id, dtrnlog_completed AS completed
                   FROM public.dogtraininglog
                  WHERE dtrnlog_dogid = $1
                    AND dtrnlog_date = current_date`,
                [dog.id]
            ),
            pool.query(
                `SELECT l.medlog_medid AS id, count(*)::integer AS doses
                   FROM public.dogmedicationlog AS l
                   JOIN public.dogmedications AS m ON m.dogmed_id = l.medlog_medid
                  WHERE m.dogmed_dogid = $1
                    AND l.medlog_givendt::date = (
                        SELECT max(latest.medlog_givendt::date)
                          FROM public.dogmedicationlog AS latest
                          JOIN public.dogmedications AS latest_med
                            ON latest_med.dogmed_id = latest.medlog_medid
                         WHERE latest_med.dogmed_dogid = $1
                    )
                  GROUP BY l.medlog_medid`,
                [dog.id]
            ),
            pool.query(
                `SELECT actlog_notes, actlog_completed
                   FROM public.dogactivitylog
                  WHERE actlog_dogid = $1
                    AND actlog_type = (SELECT acttype_id FROM public.activitytype
                                        WHERE acttype_name = 'האכלה')
                    AND actlog_date::date = current_date
                    AND actlog_notes ~ '^האכלה [1-5]$'`,
                [dog.id]
            ),
            pool.query(
                `SELECT max(actlog_date) AT TIME ZONE current_setting('TIMEZONE') AS updated_at
                   FROM public.dogactivitylog
                  WHERE actlog_dogid = $1
                    AND (actlog_dailyid IS NOT NULL OR
                         (actlog_type = (SELECT acttype_id FROM public.activitytype
                                          WHERE acttype_name = 'האכלה')
                          AND actlog_notes ~ '^האכלה [1-5]$'))`,
                [dog.id]
            ),
            pool.query(
                'SELECT max(dtrnlog_savedt) AS updated_at FROM public.dogtraininglog WHERE dtrnlog_dogid = $1',
                [dog.id]
            ),
            pool.query(
                `SELECT max(l.medlog_givendt) AT TIME ZONE current_setting('TIMEZONE') AS updated_at
                   FROM public.dogmedicationlog AS l
                   JOIN public.dogmedications AS m ON m.dogmed_id = l.medlog_medid
                  WHERE m.dogmed_dogid = $1`,
                [dog.id]
            ),
        ]);

        const activityState = new Map(activityStateResult.rows.map((row) => [row.id, row.completed === 1]));
        const trainingState = new Map(trainingStateResult.rows.map((row) => [row.id, row.completed === 1]));
        const medicationState = new Map(medicationStateResult.rows.map((row) => [row.id, row.doses]));
        const completedFeedings = new Set(feedingStateResult.rows
            .filter((row) => row.actlog_completed === 1)
            .map((row) => Number(row.actlog_notes.match(/\d+$/)[0])));
        const lastUpdated = [
            latestActivityResult.rows[0].updated_at,
            latestTrainingResult.rows[0].updated_at,
            latestMedicationResult.rows[0].updated_at,
        ].filter(Boolean).sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0] || null;

        res.json({
            dog,
            activities: activitiesResult.rows.map((activity) => ({
                ...activity,
                completed: activityState.get(activity.id) || false,
            })),
            training: trainingResult.rows.map((exercise) => ({
                ...exercise,
                completed: trainingState.get(exercise.id) || false,
            })),
            medications: medicationResult.rows.map((medication) => ({
                ...medication,
                dailyDoses: getDailyDoseCount(medication.frequency),
                completedDoses: medicationState.get(medication.id) || 0,
            })),
            feedings: Array.from({ length: 5 }, (_, index) => ({
                slot: index + 1,
                completed: completedFeedings.has(index + 1),
            })),
            lastUpdated: lastUpdated ? new Date(lastUpdated).toISOString() : null,
        });
    } catch (err) {
        next(err);
    }
});

app.post('/api/dogs/:dogId/checklist', async (req, res, next) => {
    const client = await pool.connect();
    let inTransaction = false;
    try {
        const user = await getSessionUser(getSessionToken(req));
        res.set('Cache-Control', 'no-store');
        if (!user) {
            if (getSessionToken(req)) clearSessionCookie(res);
            return res.status(401).json({ error: 'יש להתחבר כדי להמשיך.' });
        }

        const dogId = Number(req.params.dogId);
        if (!Number.isSafeInteger(dogId) || dogId < 1) {
            return res.status(400).json({ error: 'מזהה הכלב אינו תקין.' });
        }

        const body = req.body;
        const isEntryList = (value) => Array.isArray(value) &&
            value.every((entry) => entry && Number.isSafeInteger(entry.id) && entry.id > 0 &&
                typeof entry.completed === 'boolean');
        if (!body || !isEntryList(body.activities) || !isEntryList(body.training) ||
            !Array.isArray(body.feedings) || body.feedings.length !== 5 ||
            !body.feedings.every((completed) => typeof completed === 'boolean') ||
            !Array.isArray(body.medications) ||
            !body.medications.every((entry) => entry && Number.isSafeInteger(entry.id) &&
                entry.id > 0 && Number.isSafeInteger(entry.doses) && entry.doses >= 0)) {
            return res.status(400).json({ error: 'נתוני הפעילות אינם תקינים. רעננו את הדף ונסו שוב.' });
        }

        await client.query('BEGIN');
        inTransaction = true;
        const { rows: [{ saved_at: savedAt }] } = await client.query(
            'SELECT CURRENT_TIMESTAMP AS saved_at'
        );
        const { rows: dogs } = await client.query(
            `SELECT d.dog_id AS id, d.dog_activitylevel AS activity_level
               FROM public.dogs AS d
              WHERE d.dog_id = $1 AND ${dogRoleSql('d', 2)} IS NOT NULL
              FOR UPDATE OF d`,
            [dogId, user.user_id]
        );
        if (dogs.length === 0) {
            await client.query('ROLLBACK');
            inTransaction = false;
            return res.status(404).json({ error: 'לא נמצא כלב בחשבון הזה.' });
        }
        const dog = dogs[0];
        const [activitiesResult, trainingResult, medicationsResult, feedingTypeResult] = await Promise.all([
            client.query(
                'SELECT dact_id AS id, dact_type AS type FROM public.dailyactivity WHERE dact_activitylevel = $1',
                [dog.activity_level]
            ),
            client.query(
                `SELECT t.trn_id AS id
                   FROM public.training AS t
                  WHERE NOT EXISTS (
                        SELECT 1 FROM public.dogtraining AS x
                         WHERE x.dtrn_trainingid = t.trn_id AND x.dtrn_dogid = $1
                  )
                    OR EXISTS (
                        SELECT 1 FROM public.dogtraininglog AS l
                         WHERE l.dtrnlog_trainingid = t.trn_id
                           AND l.dtrnlog_dogid = $1
                           AND l.dtrnlog_completed = 1
                           AND l.dtrnlog_date = current_date
                  )`,
                [dog.id]
            ),
            client.query(
                `SELECT dogmed_id AS id, dogmed_medication AS name, dogmed_frequency AS frequency
                   FROM public.dogmedications
                  WHERE dogmed_dogid = $1
                    AND (dogmed_startdt IS NULL OR dogmed_startdt <= current_date)
                    AND (dogmed_enddt IS NULL OR dogmed_enddt >= current_date)`,
                [dog.id]
            ),
            client.query("SELECT acttype_id AS id FROM public.activitytype WHERE acttype_name = 'האכלה'"),
        ]);
        if (feedingTypeResult.rows.length === 0) {
            throw new Error('The feeding activity type is missing from the database');
        }

        const validateEntries = (entries, rows) => {
            const allowed = new Set(rows.map((row) => row.id));
            const received = entries.map((entry) => entry.id);
            return received.length === allowed.size && new Set(received).size === received.length &&
                received.every((id) => allowed.has(id));
        };
        const supportedMedications = medicationsResult.rows
            .map((medication) => ({ ...medication, dailyDoses: getDailyDoseCount(medication.frequency) }))
            .filter((medication) => medication.dailyDoses !== null);
        if (!validateEntries(body.activities, activitiesResult.rows) ||
            !validateEntries(body.training, trainingResult.rows) ||
            !validateEntries(body.medications, supportedMedications) ||
            body.medications.some((entry) => {
                const medication = supportedMedications.find((candidate) => candidate.id === entry.id);
                return medication && entry.doses > medication.dailyDoses;
            })) {
            await client.query('ROLLBACK');
            inTransaction = false;
            return res.status(400).json({ error: 'רשימת הפעילויות השתנתה. רעננו את הדף ונסו שוב.' });
        }

        await client.query(
            `DELETE FROM public.dogactivitylog
              WHERE actlog_dogid = $1
                AND (actlog_dailyid IS NOT NULL OR
                     (actlog_type = $2 AND actlog_notes ~ '^האכלה [1-5]$'))`,
            [dog.id, feedingTypeResult.rows[0].id]
        );
        await client.query(
            `DELETE FROM public.dogmedicationlog
              WHERE medlog_medid IN (
                    SELECT dogmed_id FROM public.dogmedications WHERE dogmed_dogid = $1
              )`,
            [dog.id]
        );
        await client.query('DELETE FROM public.dogtraininglog WHERE dtrnlog_dogid = $1', [dog.id]);

        for (const activity of body.activities) {
            const definition = activitiesResult.rows.find((row) => row.id === activity.id);
            await client.query(
                `INSERT INTO public.dogactivitylog
                    (actlog_dogid, actlog_type, actlog_date, actlog_notes, actlog_completed, actlog_dailyid)
                 SELECT $1, dact_type, CURRENT_TIMESTAMP::timestamp, dact_name, $3, dact_id
                   FROM public.dailyactivity
                  WHERE dact_id = $2`,
                [dog.id, definition.id, activity.completed ? 1 : 0]
            );
        }
        for (let index = 0; index < body.feedings.length; index++) {
            if (!body.feedings[index]) continue;
            await client.query(
                `INSERT INTO public.dogactivitylog
                    (actlog_dogid, actlog_type, actlog_date, actlog_notes, actlog_completed)
                 VALUES ($1, $2, CURRENT_TIMESTAMP::timestamp, $3, 1)`,
                [dog.id, feedingTypeResult.rows[0].id, `האכלה ${index + 1}`]
            );
        }
        for (const exercise of body.training) {
            await client.query(
                `INSERT INTO public.dogtraininglog
                    (dtrnlog_dogid, dtrnlog_trainingid, dtrnlog_date, dtrnlog_savedt, dtrnlog_completed)
                 VALUES ($1, $2, current_date, CURRENT_TIMESTAMP, $3)`,
                [dog.id, exercise.id, exercise.completed ? 1 : 0]
            );
            if (exercise.completed) {
                await client.query(
                    `INSERT INTO public.dogtraining (dtrn_dogid, dtrn_trainingid)
                     VALUES ($1, $2)
                     ON CONFLICT (dtrn_dogid, dtrn_trainingid) DO NOTHING`,
                    [dog.id, exercise.id]
                );
            }
        }
        for (const medication of body.medications) {
            for (let dose = 0; dose < medication.doses; dose++) {
                await client.query(
                    `INSERT INTO public.dogmedicationlog (medlog_medid, medlog_givendt)
                     VALUES ($1, CURRENT_TIMESTAMP::timestamp)`,
                    [medication.id]
                );
            }
        }

        await client.query('COMMIT');
        inTransaction = false;
        res.json({
            ok: true,
            lastUpdated: new Date(savedAt).toISOString(),
            warnings: medicationsResult.rows
                .filter((medication) => getDailyDoseCount(medication.frequency) === null)
                .map((medication) => `לא ניתן לפענח את תדירות התרופה ${medication.name || medication.id}; היא לא נכללה בשמירה.`),
        });
    } catch (err) {
        if (inTransaction) {
            try {
                await client.query('ROLLBACK');
            } catch (rollbackError) {
                return next(rollbackError);
            }
        }
        next(err);
    } finally {
        client.release();
    }
});

app.get('/api/dogs/:dogId/reminders', async (req, res, next) => {
    try {
        const user = await getSessionUser(getSessionToken(req));
        res.set('Cache-Control', 'no-store');
        if (!user) {
            if (getSessionToken(req)) clearSessionCookie(res);
            return res.status(401).json({ error: 'יש להתחבר כדי להמשיך.' });
        }

        const dogId = Number(req.params.dogId);
        if (!Number.isSafeInteger(dogId) || dogId < 1) {
            return res.status(400).json({ error: 'מזהה הכלב אינו תקין.' });
        }
        const { rows: dogs } = await pool.query(
            `SELECT d.dog_id AS id, d.dog_name AS name, d.dog_activitylevel AS activity_level,
                    ${dogRoleSql('d', 2)} AS role
               FROM public.dogs AS d
              WHERE d.dog_id = $1 AND ${dogRoleSql('d', 2)} IS NOT NULL`,
            [dogId, user.user_id]
        );
        if (dogs.length === 0) {
            return res.status(404).json({ error: 'לא נמצא כלב בחשבון הזה.' });
        }

        const [catalog, activities, training, medications, reminders, reminderResponses] = await Promise.all([
            pool.query(
                'SELECT reminder_id AS id, reminder_name AS name, reminder_description AS description FROM public.reminders ORDER BY reminder_id'
            ),
            pool.query(
                `SELECT dact_id AS id, dact_name AS name
                   FROM public.dailyactivity
                  WHERE dact_activitylevel = $1
                  ORDER BY dact_id`,
                [dogs[0].activity_level]
            ),
            pool.query('SELECT trn_id AS id, trn_name AS name FROM public.training ORDER BY trn_level, trn_id'),
            pool.query(
                `SELECT dogmed_id AS id, dogmed_medication AS name, dogmed_frequency AS frequency
                   FROM public.dogmedications
                  WHERE dogmed_dogid = $1
                    AND (dogmed_startdt IS NULL OR dogmed_startdt <= current_date)
                    AND (dogmed_enddt IS NULL OR dogmed_enddt >= current_date)
                  ORDER BY dogmed_id`,
                [dogId]
            ),
            pool.query(
                `SELECT r.dogreminder_id AS id, r.dogreminder_reminderid AS "reminderId",
                        t.reminder_name AS name, t.reminder_description AS description,
                        r.dogreminder_isrecurring AS recurring, r.dogreminder_days AS days,
                        r.dogreminder_times AS times,
                        to_char(r.dogreminder_onceat, 'YYYY-MM-DD"T"HH24:MI') AS "onceAt",
                        r.dogreminder_feedingslot AS "feedingSlot",
                        r.dogreminder_dailyactivityid AS "dailyActivityId",
                        r.dogreminder_trainingid AS "trainingId",
                        r.dogreminder_medicationid AS "medicationId",
                        to_char(r.dogreminder_last_completed_at, 'YYYY-MM-DD"T"HH24:MI')
                            AS "lastCompletedAt"
                   FROM public.dogreminder AS r
                   JOIN public.reminders AS t ON t.reminder_id = r.dogreminder_reminderid
                  WHERE r.dogreminder_dogid = $1
                  ORDER BY r.dogreminder_isrecurring DESC, r.dogreminder_onceat NULLS FIRST,
                           r.dogreminder_id`,
                [dogId]
            ),
            pool.query(
                `WITH participants AS (
                     SELECT dog_owner AS user_id FROM public.dogs WHERE dog_id = $1
                     UNION
                     SELECT dogacc_userid AS user_id FROM public.dogaccess WHERE dogacc_dogid = $1
                 )
                 SELECT response.drr_dogreminderid AS "reminderId",
                        to_char(response.drr_occurrence, 'YYYY-MM-DD"T"HH24:MI') AS occurrence,
                        bool_or(response.drr_userid = $2) AS "respondedByYou",
                        count(DISTINCT response.drr_userid) FILTER (
                            WHERE response.drr_userid IN (SELECT user_id FROM participants)
                        ) = (SELECT count(*) FROM participants) AS "allResponded"
                   FROM public.dogreminderresponse AS response
                   JOIN public.dogreminder AS r
                     ON r.dogreminder_id = response.drr_dogreminderid
                  WHERE r.dogreminder_dogid = $1
                  GROUP BY response.drr_dogreminderid, response.drr_occurrence`,
                [dogId, user.user_id]
            ),
        ]);
        const dog = dogs[0];
        const responsesByReminder = new Map();
        for (const response of reminderResponses.rows) {
            const responses = responsesByReminder.get(response.reminderId) || [];
            responses.push({
                occurrence: response.occurrence,
                respondedByYou: response.respondedByYou,
                allResponded: response.allResponded,
            });
            responsesByReminder.set(response.reminderId, responses);
        }
        res.json({
            dog: { id: dog.id, name: dog.name, role: dog.role },
            catalog: catalog.rows,
            targets: {
                activities: activities.rows,
                training: training.rows,
                medications: medications.rows.map((medication) => ({
                    ...medication,
                    dailyDoses: getDailyDoseCount(medication.frequency),
                })),
                feedingSlots: [1, 2, 3, 4, 5],
            },
            reminders: reminders.rows.map((reminder) => ({
                ...reminder,
                message: reminder.description.replaceAll('<שם הכלב>', dog.name),
                responses: responsesByReminder.get(reminder.id) || [],
            })),
        });
    } catch (err) {
        next(err);
    }
});

app.post('/api/dogs/:dogId/reminders', async (req, res, next) => {
    const client = await pool.connect();
    let inTransaction = false;
    try {
        const user = await getSessionUser(getSessionToken(req));
        res.set('Cache-Control', 'no-store');
        if (!user) {
            if (getSessionToken(req)) clearSessionCookie(res);
            return res.status(401).json({ error: 'יש להתחבר כדי להמשיך.' });
        }
        const dogId = Number(req.params.dogId);
        if (!Number.isSafeInteger(dogId) || dogId < 1) {
            return res.status(400).json({ error: 'מזהה הכלב אינו תקין.' });
        }
        const body = req.body;
        if (!body || !Number.isSafeInteger(body.reminderId) || body.reminderId < 1 ||
            typeof body.recurring !== 'boolean') {
            return res.status(400).json({ error: 'פרטי התזכורת אינם תקינים.' });
        }

        const times = body.times;
        const days = body.days;
        const validTime = (time) => typeof time === 'string' &&
            /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time);
        if (body.recurring) {
            if (!Array.isArray(days) || days.length === 0 ||
                days.some((day) => !Number.isInteger(day) || day < 1 || day > 7) ||
                new Set(days).size !== days.length ||
                !Array.isArray(times) || times.length === 0 ||
                times.some((time) => !validTime(time)) || new Set(times).size !== times.length) {
                return res.status(400).json({ error: 'יש לבחור ימים ושעות תקינים לתזכורת קבועה.' });
            }
        } else {
            if (typeof body.onceAt !== 'string' ||
                !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(body.onceAt)) {
                return res.status(400).json({ error: 'יש לבחור תאריך ושעה תקינים לתזכורת חד-פעמית.' });
            }
            const date = new Date(`${body.onceAt}:00Z`);
            if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 16) !== body.onceAt) {
                return res.status(400).json({ error: 'יש לבחור תאריך ושעה תקינים לתזכורת חד-פעמית.' });
            }
            const { rows: [validDate] } = await client.query(
                'SELECT $1::date >= current_date AS valid',
                [body.onceAt.slice(0, 10)]
            );
            if (!validDate.valid) {
                return res.status(400).json({ error: 'אפשר לבחור רק את התאריך הנוכחי או תאריך עתידי.' });
            }
        }

        await client.query('BEGIN');
        inTransaction = true;
        const { rows: dogs } = await client.query(
            `SELECT d.dog_id AS id, d.dog_activitylevel AS activity_level
               FROM public.dogs AS d
              WHERE d.dog_id = $1 AND ${dogRoleSql('d', 2)} IS NOT NULL
              FOR UPDATE OF d`,
            [dogId, user.user_id]
        );
        if (dogs.length === 0) {
            await client.query('ROLLBACK');
            inTransaction = false;
            return res.status(404).json({ error: 'לא נמצא כלב בחשבון הזה.' });
        }
        const { rows: reminderTypes } = await client.query(
            'SELECT reminder_name AS name FROM public.reminders WHERE reminder_id = $1',
            [body.reminderId]
        );
        if (reminderTypes.length === 0) {
            await client.query('ROLLBACK');
            inTransaction = false;
            return res.status(400).json({ error: 'סוג התזכורת שנבחר אינו קיים.' });
        }
        const reminderName = reminderTypes[0].name;
        const targetId = body.targetId;
        const feedingSlot = body.feedingSlot;
        let dailyActivityId = null;
        let trainingId = null;
        let medicationId = null;

        if (reminderName === 'האכלה') {
            if (!Number.isSafeInteger(feedingSlot) || feedingSlot < 1 || feedingSlot > 5) {
                await client.query('ROLLBACK');
                inTransaction = false;
                return res.status(400).json({ error: 'יש לבחור אחת מחמש ההאכלות.' });
            }
        } else if (reminderName === 'פעילות') {
            const { rows } = await client.query(
                'SELECT dact_id FROM public.dailyactivity WHERE dact_id = $1 AND dact_activitylevel = $2',
                [targetId, dogs[0].activity_level]
            );
            if (!Number.isSafeInteger(targetId) || rows.length === 0) {
                await client.query('ROLLBACK');
                inTransaction = false;
                return res.status(400).json({ error: 'יש לבחור פעילות מתאימה לכלב.' });
            }
            dailyActivityId = targetId;
        } else if (reminderName === 'אילוף') {
            const { rows } = await client.query('SELECT trn_id FROM public.training WHERE trn_id = $1', [targetId]);
            if (!Number.isSafeInteger(targetId) || rows.length === 0) {
                await client.query('ROLLBACK');
                inTransaction = false;
                return res.status(400).json({ error: 'יש לבחור תרגיל אילוף.' });
            }
            trainingId = targetId;
        } else if (reminderName === 'תרופה') {
            const { rows } = await client.query(
                `SELECT dogmed_id, dogmed_frequency
                   FROM public.dogmedications
                  WHERE dogmed_id = $1 AND dogmed_dogid = $2
                    AND (dogmed_startdt IS NULL OR dogmed_startdt <= current_date)
                    AND (dogmed_enddt IS NULL OR dogmed_enddt >= current_date)`,
                [targetId, dogId]
            );
            if (!Number.isSafeInteger(targetId) || rows.length === 0 ||
                getDailyDoseCount(rows[0]?.dogmed_frequency) === null) {
                await client.query('ROLLBACK');
                inTransaction = false;
                return res.status(400).json({ error: 'יש לבחור תרופה פעילה עם תדירות יומית תקינה.' });
            }
            medicationId = targetId;
        } else if (reminderName !== 'וטרינר') {
            await client.query('ROLLBACK');
            inTransaction = false;
            return res.status(400).json({ error: 'סוג התזכורת אינו נתמך.' });
        } else if (targetId !== undefined || feedingSlot !== undefined) {
            await client.query('ROLLBACK');
            inTransaction = false;
            return res.status(400).json({ error: 'תזכורת וטרינר אינה דורשת בחירת פעולה.' });
        }

        const { rows: [saved] } = await client.query(
            `INSERT INTO public.dogreminder
                (dogreminder_dogid, dogreminder_reminderid, dogreminder_isrecurring,
                 dogreminder_days, dogreminder_times, dogreminder_onceat, dogreminder_feedingslot,
                 dogreminder_dailyactivityid, dogreminder_trainingid, dogreminder_medicationid)
             VALUES ($1, $2, $3, $4::smallint[], $5::time[], $6::timestamp, $7, $8, $9, $10)
             RETURNING dogreminder_id AS id`,
            [dogId, body.reminderId, body.recurring, body.recurring ? days : [],
                body.recurring ? times : [], body.recurring ? null : body.onceAt.replace('T', ' '),
                reminderName === 'האכלה' ? feedingSlot : null, dailyActivityId, trainingId, medicationId]
        );
        await client.query('COMMIT');
        inTransaction = false;
        res.status(201).json({ id: saved.id });
    } catch (err) {
        if (inTransaction) {
            try {
                await client.query('ROLLBACK');
            } catch (rollbackError) {
                return next(rollbackError);
            }
        }
        next(err);
    } finally {
        client.release();
    }
});

app.delete('/api/dogs/:dogId/reminders/:reminderId', async (req, res, next) => {
    try {
        const user = await getSessionUser(getSessionToken(req));
        res.set('Cache-Control', 'no-store');
        if (!user) {
            if (getSessionToken(req)) clearSessionCookie(res);
            return res.status(401).json({ error: 'יש להתחבר כדי להמשיך.' });
        }
        const dogId = Number(req.params.dogId);
        const reminderId = Number(req.params.reminderId);
        if (!Number.isSafeInteger(dogId) || dogId < 1 ||
            !Number.isSafeInteger(reminderId) || reminderId < 1) {
            return res.status(400).json({ error: 'מזהה התזכורת אינו תקין.' });
        }
        const { rowCount } = await pool.query(
            `DELETE FROM public.dogreminder AS r
              USING public.dogs AS d
             WHERE r.dogreminder_id = $1 AND r.dogreminder_dogid = $2
               AND d.dog_id = r.dogreminder_dogid
              AND ${dogRoleSql('d', 3)} IS NOT NULL`,
            [reminderId, dogId, user.user_id]
        );
        if (rowCount === 0) {
            return res.status(404).json({ error: 'התזכורת לא נמצאה.' });
        }
        res.json({ ok: true });
    } catch (err) {
        next(err);
    }
});

function reminderHasOccurrence(reminder, occurrence) {
    if (!reminder.dogreminder_isrecurring) return reminder.once_at === occurrence;
    const dateTime = new Date(`${occurrence}:00Z`);
    const weekday = ((dateTime.getUTCDay() + 6) % 7) + 1;
    const time = `${occurrence.slice(11)}:00`;
    return reminder.dogreminder_days.includes(weekday) &&
        reminder.dogreminder_times.some((scheduled) => String(scheduled).startsWith(time));
}

app.post('/api/dogs/:dogId/reminders/:reminderId/response', async (req, res, next) => {
    let client;
    let inTransaction = false;
    try {
        const user = await getSessionUser(getSessionToken(req));
        res.set('Cache-Control', 'no-store');
        if (!user) {
            if (getSessionToken(req)) clearSessionCookie(res);
            return res.status(401).json({ error: 'יש להתחבר כדי להמשיך.' });
        }
        const dogId = Number(req.params.dogId);
        const reminderId = Number(req.params.reminderId);
        const occurrence = req.body?.occurrence;
        if (!Number.isSafeInteger(dogId) || dogId < 1 ||
            !Number.isSafeInteger(reminderId) || reminderId < 1 ||
            typeof occurrence !== 'string' ||
            !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(occurrence)) {
            return res.status(400).json({ error: 'פרטי התגובה לתזכורת אינם תקינים.' });
        }

        client = await pool.connect();
        await client.query('BEGIN');
        inTransaction = true;
        const { rows: reminders } = await client.query(
            `SELECT r.*,
                    to_char(r.dogreminder_onceat, 'YYYY-MM-DD"T"HH24:MI') AS once_at
               FROM public.dogreminder AS r
               JOIN public.dogs AS d ON d.dog_id = r.dogreminder_dogid
              WHERE r.dogreminder_id = $1 AND r.dogreminder_dogid = $2
                AND ${dogRoleSql('d', 3)} IS NOT NULL
              FOR UPDATE OF r, d`,
            [reminderId, dogId, user.user_id]
        );
        if (reminders.length === 0) {
            await client.query('ROLLBACK');
            inTransaction = false;
            return res.status(404).json({ error: 'התזכורת לא נמצאה.' });
        }
        if (!reminderHasOccurrence(reminders[0], occurrence)) {
            await client.query('ROLLBACK');
            inTransaction = false;
            return res.status(400).json({ error: 'מועד התזכורת אינו תואם ללוח הזמנים שלה.' });
        }
        await client.query(
            `INSERT INTO public.dogreminderresponse
                (drr_dogreminderid, drr_userid, drr_occurrence, drr_response)
             VALUES ($1, $2, $3::timestamp, 'not_done')
             ON CONFLICT (drr_dogreminderid, drr_occurrence, drr_userid)
             DO NOTHING`,
            [reminderId, user.user_id, occurrence.replace('T', ' ')]
        );
        await client.query('COMMIT');
        inTransaction = false;
        res.json({ ok: true });
    } catch (err) {
        if (inTransaction) {
            try {
                await client.query('ROLLBACK');
            } catch (rollbackError) {
                return next(rollbackError);
            }
        }
        next(err);
    } finally {
        if (client) client.release();
    }
});

app.post('/api/dogs/:dogId/reminders/:reminderId/complete', async (req, res, next) => {
    const client = await pool.connect();
    let inTransaction = false;
    try {
        const user = await getSessionUser(getSessionToken(req));
        res.set('Cache-Control', 'no-store');
        if (!user) {
            if (getSessionToken(req)) clearSessionCookie(res);
            return res.status(401).json({ error: 'יש להתחבר כדי להמשיך.' });
        }
        const dogId = Number(req.params.dogId);
        const reminderId = Number(req.params.reminderId);
        const occurrence = req.body?.occurrence;
        if (!Number.isSafeInteger(dogId) || dogId < 1 ||
            !Number.isSafeInteger(reminderId) || reminderId < 1 ||
            typeof occurrence !== 'string' ||
            !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(occurrence)) {
            return res.status(400).json({ error: 'פרטי השלמת התזכורת אינם תקינים.' });
        }

        await client.query('BEGIN');
        inTransaction = true;
        const { rows: entries } = await client.query(
            `SELECT r.*, t.reminder_name AS name,
                    to_char(r.dogreminder_onceat, 'YYYY-MM-DD"T"HH24:MI') AS once_at,
                    to_char(r.dogreminder_last_completed_at, 'YYYY-MM-DD"T"HH24:MI') AS last_completed_at
               FROM public.dogreminder AS r
               JOIN public.reminders AS t ON t.reminder_id = r.dogreminder_reminderid
               JOIN public.dogs AS d ON d.dog_id = r.dogreminder_dogid
              WHERE r.dogreminder_id = $1 AND r.dogreminder_dogid = $2
                AND ${dogRoleSql('d', 3)} IS NOT NULL
              FOR UPDATE OF r, d`,
            [reminderId, dogId, user.user_id]
        );
        if (entries.length === 0) {
            await client.query('ROLLBACK');
            inTransaction = false;
            return res.status(404).json({ error: 'התזכורת לא נמצאה.' });
        }
        const reminder = entries[0];
        if (!reminderHasOccurrence(reminder, occurrence)) {
            await client.query('ROLLBACK');
            inTransaction = false;
            return res.status(400).json({ error: 'מועד התזכורת אינו תואם ללוח הזמנים שלה.' });
        }
        await client.query(
            `INSERT INTO public.dogreminderresponse
                (drr_dogreminderid, drr_userid, drr_occurrence, drr_response)
             VALUES ($1, $2, $3::timestamp, 'done')
             ON CONFLICT (drr_dogreminderid, drr_occurrence, drr_userid)
             DO UPDATE SET drr_response = 'done'`,
            [reminderId, user.user_id, occurrence.replace('T', ' ')]
        );
        if (reminder.last_completed_at === occurrence) {
            await client.query('COMMIT');
            inTransaction = false;
            return res.json({ ok: true, alreadyCompleted: true });
        }

        if (reminder.name === 'האכלה') {
            const { rows: [feedingType] } = await client.query(
                "SELECT acttype_id FROM public.activitytype WHERE acttype_name = 'האכלה'"
            );
            if (!feedingType) throw new Error('The feeding activity type is missing from the database');
            await client.query(
                `INSERT INTO public.dogactivitylog
                    (actlog_dogid, actlog_type, actlog_date, actlog_notes, actlog_completed)
                 SELECT $1, $2, CURRENT_TIMESTAMP::timestamp, $3, 1
                  WHERE NOT EXISTS (
                      SELECT 1 FROM public.dogactivitylog
                       WHERE actlog_dogid = $1 AND actlog_type = $2 AND actlog_notes = $3
                         AND actlog_date::date = current_date AND actlog_completed = 1
                  )`,
                [dogId, feedingType.acttype_id, `האכלה ${reminder.dogreminder_feedingslot}`]
            );
        } else if (reminder.name === 'פעילות') {
            await client.query(
                `INSERT INTO public.dogactivitylog
                    (actlog_dogid, actlog_type, actlog_date, actlog_notes, actlog_completed, actlog_dailyid)
                 SELECT $1, a.dact_type, CURRENT_TIMESTAMP::timestamp, a.dact_name, 1, a.dact_id
                   FROM public.dailyactivity AS a
                  WHERE a.dact_id = $2
                    AND NOT EXISTS (
                        SELECT 1 FROM public.dogactivitylog AS l
                         WHERE l.actlog_dogid = $1 AND l.actlog_dailyid = a.dact_id
                           AND l.actlog_date::date = current_date AND l.actlog_completed = 1
                    )`,
                [dogId, reminder.dogreminder_dailyactivityid]
            );
        } else if (reminder.name === 'אילוף') {
            await client.query(
                `INSERT INTO public.dogtraininglog
                    (dtrnlog_dogid, dtrnlog_trainingid, dtrnlog_date, dtrnlog_savedt, dtrnlog_completed)
                 VALUES ($1, $2, current_date, CURRENT_TIMESTAMP, 1)
                 ON CONFLICT (dtrnlog_dogid, dtrnlog_trainingid)
                 DO UPDATE SET dtrnlog_date = current_date, dtrnlog_savedt = CURRENT_TIMESTAMP,
                               dtrnlog_completed = 1`,
                [dogId, reminder.dogreminder_trainingid]
            );
            await client.query(
                `INSERT INTO public.dogtraining (dtrn_dogid, dtrn_trainingid)
                 VALUES ($1, $2) ON CONFLICT (dtrn_dogid, dtrn_trainingid) DO NOTHING`,
                [dogId, reminder.dogreminder_trainingid]
            );
        } else if (reminder.name === 'תרופה') {
            const { rows: medicationRows } = await client.query(
                `SELECT dogmed_frequency
                   FROM public.dogmedications
                  WHERE dogmed_id = $1 AND dogmed_dogid = $2`,
                [reminder.dogreminder_medicationid, dogId]
            );
            const dailyDoses = getDailyDoseCount(medicationRows[0]?.dogmed_frequency);
            if (dailyDoses === null) throw new Error('The medication schedule is no longer supported');
            const { rows: [doseCount] } = await client.query(
                `SELECT count(*)::integer AS count
                   FROM public.dogmedicationlog
                  WHERE medlog_medid = $1 AND medlog_givendt::date = current_date`,
                [reminder.dogreminder_medicationid]
            );
            if (doseCount.count < dailyDoses) {
                await client.query(
                    `INSERT INTO public.dogmedicationlog (medlog_medid, medlog_givendt)
                     VALUES ($1, CURRENT_TIMESTAMP::timestamp)`,
                    [reminder.dogreminder_medicationid]
                );
            }
        } else if (reminder.name === 'וטרינר') {
            const { rows: [careType] } = await client.query(
                "SELECT acttype_id FROM public.activitytype WHERE acttype_name = 'טיפול'"
            );
            if (!careType) throw new Error('The care activity type is missing from the database');
            await client.query(
                `INSERT INTO public.dogactivitylog
                    (actlog_dogid, actlog_type, actlog_date, actlog_notes, actlog_completed)
                 VALUES ($1, $2, CURRENT_TIMESTAMP::timestamp, 'תור לוטרינר', 1)`,
                [dogId, careType.acttype_id]
            );
        }

        await client.query(
            `UPDATE public.dogreminder
                SET dogreminder_last_completed_at = $3::timestamp
              WHERE dogreminder_id = $1 AND dogreminder_dogid = $2`,
            [reminderId, dogId, occurrence.replace('T', ' ')]
        );
        await client.query('COMMIT');
        inTransaction = false;
        res.json({ ok: true });
    } catch (err) {
        if (inTransaction) {
            try {
                await client.query('ROLLBACK');
            } catch (rollbackError) {
                return next(rollbackError);
            }
        }
        next(err);
    } finally {
        client.release();
    }
});

function parseDogInput(body) {
    const {
        name, typeId, weight, birthdate, isFirst, hasSpecialNeeds,
        activityLevel, isMale, isSpayed, medication,
    } = body || {};
    const cleanName = isString(name) ? name.trim() : '';
    if (!cleanName || cleanName.length > 15) {
        return { error: 'יש להזין שם כלב באורך של 1 עד 15 תווים.' };
    }
    if (!Number.isSafeInteger(typeId) || typeId < 1) {
        return { error: 'יש לבחור סוג ותת-סוג כלב.' };
    }
    if (!isString(weight) || !/^(?:0|[1-9]\d?)(?:\.\d{1,2})?$/.test(weight) || Number(weight) <= 0) {
        return { error: 'יש להזין משקל תקין בין 0.01 ל-99.99 ק״ג.' };
    }
    if (!isString(birthdate) || !/^\d{4}-\d{2}-\d{2}$/.test(birthdate)) {
        return { error: 'יש להזין תאריך לידה תקין.' };
    }
    const parsedBirthdate = new Date(`${birthdate}T00:00:00.000Z`);
    if (Number.isNaN(parsedBirthdate.getTime())
        || parsedBirthdate.toISOString().slice(0, 10) !== birthdate
        || birthdate > new Date().toISOString().slice(0, 10)) {
        return { error: 'תאריך הלידה אינו תקין או שהוא בעתיד.' };
    }
    const optionalBoolean = (value) => value === undefined ? 0
        : typeof value === 'boolean' ? Number(value) : null;
    const firstValue = optionalBoolean(isFirst);
    const specialNeedsValue = optionalBoolean(hasSpecialNeeds);
    const spayedValue = optionalBoolean(isSpayed);
    if (firstValue === null || specialNeedsValue === null || spayedValue === null) {
        return { error: 'אחד מערכי תיבות הסימון אינו תקין.' };
    }
    if (!Number.isInteger(activityLevel) || activityLevel < 1 || activityLevel > 3) {
        return { error: 'יש לבחור רמת פעילות.' };
    }
    if (typeof isMale !== 'boolean') {
        return { error: 'יש לבחור זכר או נקבה.' };
    }
    if (medication !== undefined && medication !== null &&
        (typeof medication !== 'object' || Array.isArray(medication))) {
        return { error: 'פרטי הטיפול התרופתי אינם תקינים.' };
    }
    const medicationInput = medication || {};
    const medicationText = (value) => value === undefined || value === null
        ? '' : isString(value) ? value.trim() : null;
    const medicationName = medicationText(medicationInput.name);
    const medicationFrequency = medicationText(medicationInput.frequency);
    const medicationDosage = medicationText(medicationInput.dosage);
    const medicationUnit = medicationText(medicationInput.unit);
    const medicationNotes = medicationText(medicationInput.notes);
    const hasMedicationDetails = medicationName !== '';
    const medicationValues = [
        medicationName, medicationFrequency, medicationDosage, medicationUnit, medicationNotes,
    ];
    if (medicationValues.includes(null) ||
        (medicationNotes !== '' && !hasMedicationDetails) ||
        (hasMedicationDetails && (
            !medicationName || medicationName.length > 100 ||
            !/^[1-9]\d*$/.test(medicationFrequency) ||
            !Number.isSafeInteger(Number(medicationFrequency)) || Number(medicationFrequency) > 2147483647 ||
            !/^[1-9]\d*$/.test(medicationDosage) ||
            !Number.isSafeInteger(Number(medicationDosage)) || Number(medicationDosage) > 2147483647 ||
            !['גרם', 'מ״ל'].includes(medicationUnit) ||
            medicationNotes.length > 1000
        ))) {
        return { error: 'יש למלא את כל פרטי הטיפול התרופתי בערכים תקינים.' };
    }
    return {
        value: {
            name: cleanName, typeId, weight, birthdate, firstValue, specialNeedsValue,
            activityLevel, isMale, spayedValue, medicationName, medicationFrequency,
            medicationDosage, medicationUnit, medicationNotes, hasMedicationDetails,
        },
    };
}

// ---- Dog sharing ----
// An owner or co-owner (a "manager") shares the dog with another registered user (found by
// email) as a co-owner or as a sitter. Rules:
//  - a sitter sees everything and ticks the checklist, nothing else;
//  - a co-owner can do everything the owner can;
//  - nobody can remove an owner or co-owner: owners can only give up their own ownership
//    (POST .../leave), and only while the dog keeps another owner, so a dog is never left
//    without an owner. Managers can remove sitters.
// People without manager rights get 404, the same as for a dog that does not exist, so the
// routes don't reveal other people's dogs.
const SHARE_ROLES = ['coowner', 'sitter'];

// Checks the session and that the signed-in user manages the dog in the URL. On failure it sends
// the error response itself and returns null.
async function requireDogManager(req, res) {
    const token = getSessionToken(req);
    const user = await getSessionUser(token);
    res.set('Cache-Control', 'no-store');
    if (!user) {
        if (token) clearSessionCookie(res);
        res.status(401).json({ error: 'יש להתחבר כדי להמשיך.' });
        return null;
    }
    const dogId = Number(req.params.dogId);
    if (!Number.isSafeInteger(dogId) || dogId < 1) {
        res.status(400).json({ error: 'מזהה הכלב אינו תקין.' });
        return null;
    }
    const { rows } = await pool.query(
        `SELECT d.dog_id, d.dog_name, d.dog_owner FROM public.dogs AS d
          WHERE d.dog_id = $1 AND ${dogRoleSql('d', 2)} IN ${MANAGER_ROLES}`,
        [dogId, user.user_id]
    );
    if (rows.length === 0) {
        res.status(404).json({ error: 'לא נמצא כלב בחשבון הזה.' });
        return null;
    }
    return { user, dogId, dogName: rows[0].dog_name, ownerId: rows[0].dog_owner };
}

app.get('/api/dogs/:dogId/shares', async (req, res, next) => {
    try {
        const dog = await requireDogManager(req, res);
        if (!dog) return;
        const { rows: owners } = await pool.query(
            'SELECT user_id AS "userId", user_name AS name, user_email AS email FROM public.users WHERE user_id = $1',
            [dog.ownerId]
        );
        const { rows } = await pool.query(
            `SELECT u.user_id AS "userId", u.user_name AS name, u.user_email AS email,
                    a.dogacc_role AS role
               FROM public.dogaccess AS a
               JOIN public.users AS u ON u.user_id = a.dogacc_userid
              WHERE a.dogacc_dogid = $1
              ORDER BY a.dogacc_role, u.user_name, u.user_id`,
            [dog.dogId]
        );
        res.json({
            dog: { id: dog.dogId, name: dog.dogName },
            owner: { ...owners[0], role: 'owner' },
            shares: rows,
            youAreOwner: dog.ownerId === dog.user.user_id,
        });
    } catch (err) {
        next(err);
    }
});

app.post('/api/dogs/:dogId/shares', async (req, res, next) => {
    try {
        const dog = await requireDogManager(req, res);
        if (!dog) return;
        const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
        if (!email || email.length > MAX_EMAIL || !EMAIL_RE.test(email)) {
            return res.status(400).json({ error: 'יש להזין כתובת אימייל תקינה.' });
        }
        // The role is chosen by the person sharing. Left out = the weaker role (sitter).
        const role = req.body?.role === undefined ? 'sitter' : req.body.role;
        if (!SHARE_ROLES.includes(role)) {
            return res.status(400).json({ error: 'יש לבחור תפקיד: בעלים משותף או מטפל/ת.' });
        }
        const { rows: found } = await pool.query(
            'SELECT user_id, user_name, user_email FROM public.users WHERE lower(user_email) = lower($1)',
            [email]
        );
        if (found.length === 0) {
            return res.status(404).json({ error: 'לא נמצא משתמש רשום עם האימייל הזה. הוא/היא צריכים להירשם קודם.' });
        }
        const target = found[0];
        if (target.user_id === dog.user.user_id) {
            return res.status(400).json({ error: 'יש לך כבר גישה מלאה לכלב הזה.' });
        }
        if (target.user_id === dog.ownerId) {
            return res.status(400).json({ error: 'המשתמש הזה הוא כבר הבעלים של הכלב.' });
        }
        const { rowCount } = await pool.query(
            `INSERT INTO public.dogaccess (dogacc_dogid, dogacc_userid, dogacc_role)
             VALUES ($1, $2, $3)
             ON CONFLICT (dogacc_dogid, dogacc_userid) DO NOTHING`,
            [dog.dogId, target.user_id, role]
        );
        if (rowCount === 0) {
            return res.status(409).json({ error: 'הכלב כבר משותף עם המשתמש הזה.' });
        }
        res.status(201).json({
            share: { userId: target.user_id, name: target.user_name, email: target.user_email, role },
        });
    } catch (err) {
        next(err);
    }
});

// Managers can remove sitters only. Owners and co-owners leave on their own (POST .../leave).
app.delete('/api/dogs/:dogId/shares/:userId', async (req, res, next) => {
    try {
        const dog = await requireDogManager(req, res);
        if (!dog) return;
        const userId = Number(req.params.userId);
        if (!Number.isSafeInteger(userId) || userId < 1) {
            return res.status(400).json({ error: 'מזהה המשתמש אינו תקין.' });
        }
        const OWNER_REMOVAL_ERROR = 'אי אפשר להסיר בעלים אחר. כל בעלים יכול לוותר רק על הבעלות של עצמו.';
        if (userId === dog.ownerId) {
            return res.status(403).json({ error: OWNER_REMOVAL_ERROR });
        }
        const { rowCount } = await pool.query(
            `DELETE FROM public.dogaccess
              WHERE dogacc_dogid = $1 AND dogacc_userid = $2 AND dogacc_role = 'sitter'`,
            [dog.dogId, userId]
        );
        if (rowCount === 0) {
            const { rowCount: isCoowner } = await pool.query(
                'SELECT 1 FROM public.dogaccess WHERE dogacc_dogid = $1 AND dogacc_userid = $2',
                [dog.dogId, userId]
            );
            return isCoowner
                ? res.status(403).json({ error: OWNER_REMOVAL_ERROR })
                : res.status(404).json({ error: 'הכלב אינו משותף עם המשתמש הזה.' });
        }
        res.json({ ok: true });
    } catch (err) {
        next(err);
    }
});

// "Leave the dog": the signed-in user gives up their own access. A sitter or co-owner just loses
// their access row. The owner (dogs.dog_owner) can leave only if there is a co-owner: the oldest
// co-owner then becomes the owner. Otherwise the answer is 409 and nothing changes.
app.post('/api/dogs/:dogId/leave', async (req, res, next) => {
    let client;
    let inTransaction = false;
    try {
        const token = getSessionToken(req);
        const user = await getSessionUser(token);
        res.set('Cache-Control', 'no-store');
        if (!user) {
            if (token) clearSessionCookie(res);
            return res.status(401).json({ error: 'יש להתחבר כדי להמשיך.' });
        }
        const dogId = Number(req.params.dogId);
        if (!Number.isSafeInteger(dogId) || dogId < 1) {
            return res.status(400).json({ error: 'מזהה הכלב אינו תקין.' });
        }
        client = await pool.connect();
        await client.query('BEGIN');
        inTransaction = true;
        // Lock the dog row, so two owners leaving at the same moment can't both succeed.
        const { rows: dogs } = await client.query(
            'SELECT dog_owner FROM public.dogs WHERE dog_id = $1 FOR UPDATE', [dogId]);
        let left = false;
        if (dogs.length > 0 && dogs[0].dog_owner === user.user_id) {
            const { rows: coowners } = await client.query(
                `SELECT dogacc_userid FROM public.dogaccess
                  WHERE dogacc_dogid = $1 AND dogacc_role = 'coowner'
                  ORDER BY dogacc_id LIMIT 1`,
                [dogId]
            );
            if (coowners.length === 0) {
                await client.query('ROLLBACK');
                inTransaction = false;
                return res.status(409).json({
                    error: 'אי אפשר להסיר את המעקב על הבעלות: אין לכלב בעלים נוסף. הוסיפו בעלים משותף ואז נסו שוב.',
                });
            }
            const newOwner = coowners[0].dogacc_userid;
            await client.query(
                'DELETE FROM public.dogaccess WHERE dogacc_dogid = $1 AND dogacc_userid = $2',
                [dogId, newOwner]);
            await client.query('UPDATE public.dogs SET dog_owner = $2 WHERE dog_id = $1', [dogId, newOwner]);
            left = true;
        } else if (dogs.length > 0) {
            const { rowCount } = await client.query(
                'DELETE FROM public.dogaccess WHERE dogacc_dogid = $1 AND dogacc_userid = $2',
                [dogId, user.user_id]);
            left = rowCount > 0;
        }
        if (!left) {
            await client.query('ROLLBACK');
            inTransaction = false;
            return res.status(404).json({ error: 'לא נמצא כלב בחשבון הזה.' });
        }
        await client.query('COMMIT');
        inTransaction = false;
        res.json({ ok: true });
    } catch (err) {
        if (inTransaction) await client.query('ROLLBACK').catch(() => {});
        next(err);
    } finally {
        if (client) client.release();
    }
});

app.put('/api/dogs/:dogId', async (req, res, next) => {
    let client;
    let inTransaction = false;
    try {
        const user = await getSessionUser(getSessionToken(req));
        if (!user) {
            if (getSessionToken(req)) clearSessionCookie(res);
            return res.status(401).json({ error: 'יש להתחבר כדי להמשיך.' });
        }
        const dogId = Number(req.params.dogId);
        if (!Number.isSafeInteger(dogId) || dogId < 1) {
            return res.status(400).json({ error: 'מזהה הכלב אינו תקין.' });
        }
        client = await pool.connect();
        await client.query('BEGIN');
        inTransaction = true;
        const { rows: ownedDogs } = await client.query(
            `SELECT dog_id, dog_name, dog_type, dog_weight::text AS weight,
                    dog_birthdate::text AS birthdate, dog_isfirst = 1 AS "isFirst",
                    dog_isspecialneeds = 1 AS "hasSpecialNeeds",
                    dog_activitylevel AS "activityLevel", dog_ismale = 1 AS "isMale",
                    dog_isspayed = 1 AS "isSpayed"
               FROM public.dogs AS d
              WHERE d.dog_id = $1 AND ${dogRoleSql('d', 2)} IN ${MANAGER_ROLES}
              FOR UPDATE OF d`,
            [dogId, user.user_id]
        );
        if (ownedDogs.length === 0) {
            await client.query('ROLLBACK');
            inTransaction = false;
            return res.status(404).json({ error: 'לא נמצא כלב בחשבון הזה.' });
        }
        const existingDog = ownedDogs[0];
        const input = req.body && typeof req.body === 'object' && !Array.isArray(req.body)
            ? req.body : {};
        if (input.name !== undefined &&
            (!isString(input.name) || input.name.trim() !== existingDog.dog_name)) {
            await client.query('ROLLBACK');
            inTransaction = false;
            return res.status(400).json({ error: 'לא ניתן לשנות את שם הכלב.' });
        }
        if (input.hasSpecialNeeds !== undefined &&
            (typeof input.hasSpecialNeeds !== 'boolean' ||
                input.hasSpecialNeeds !== existingDog.hasSpecialNeeds)) {
            await client.query('ROLLBACK');
            inTransaction = false;
            return res.status(400).json({ error: 'לא ניתן לשנות את הצרכים המיוחדים בעדכון זה.' });
        }
        const keepExistingWhenBlank = (value, existingValue) =>
            value === undefined || value === null || value === '' ? existingValue : value;
        const parsed = parseDogInput({
            ...input,
            name: existingDog.dog_name,
            typeId: keepExistingWhenBlank(input.typeId, existingDog.dog_type),
            weight: keepExistingWhenBlank(input.weight, existingDog.weight),
            birthdate: keepExistingWhenBlank(input.birthdate, existingDog.birthdate),
            isFirst: input.isFirst === undefined ? existingDog.isFirst : input.isFirst,
            hasSpecialNeeds: existingDog.hasSpecialNeeds,
            activityLevel: keepExistingWhenBlank(input.activityLevel, existingDog.activityLevel),
            isMale: input.isMale === undefined ? existingDog.isMale : input.isMale,
            isSpayed: input.isSpayed === undefined ? existingDog.isSpayed : input.isSpayed,
        });
        if (parsed.error) {
            await client.query('ROLLBACK');
            inTransaction = false;
            return res.status(400).json({ error: parsed.error });
        }
        const dog = parsed.value;
        const { rows: breeds } = await client.query(
            'SELECT doprm_id FROM public.dogsparams WHERE doprm_id = $1',
            [dog.typeId]
        );
        if (breeds.length === 0) {
            await client.query('ROLLBACK');
            inTransaction = false;
            return res.status(400).json({ error: 'סוג או תת-סוג הכלב שנבחרו אינם קיימים.' });
        }

        await client.query(
            `UPDATE public.dogs
                SET dog_name = $2, dog_type = $3, dog_weight = $4, dog_birthdate = $5,
                    dog_isfirst = $6, dog_isspecialneeds = $7, dog_activitylevel = $8,
                    dog_ismale = $9, dog_isspayed = $10, dog_updatedt = CURRENT_TIMESTAMP,
                    dog_updatedby = $11
              WHERE dog_id = $1`,
            [
                dogId, dog.name, dog.typeId, dog.weight, dog.birthdate, dog.firstValue,
                dog.specialNeedsValue, dog.activityLevel, Number(dog.isMale), dog.spayedValue,
                user.user_id,
            ]
        );
        await client.query(
            `DELETE FROM public.dogactivitylog
              WHERE actlog_dogid = $1
                AND (actlog_dailyid IS NOT NULL OR actlog_notes ~ '^האכלה [1-5]$')`,
            [dogId]
        );
        await client.query('DELETE FROM public.dogtraininglog WHERE dtrnlog_dogid = $1', [dogId]);
        await client.query('DELETE FROM public.dogtraining WHERE dtrn_dogid = $1', [dogId]);
        await client.query(
            `DELETE FROM public.dogmedicationlog
              WHERE medlog_medid IN (
                    SELECT dogmed_id FROM public.dogmedications WHERE dogmed_dogid = $1
              )`,
            [dogId]
        );
        if (Object.prototype.hasOwnProperty.call(input, 'medication')) {
            const { rows: medications } = await client.query(
                `SELECT dogmed_id
                   FROM public.dogmedications
                  WHERE dogmed_dogid = $1
                    AND (dogmed_enddt IS NULL OR dogmed_enddt >= current_date)
                    AND (dogmed_startdt IS NULL OR dogmed_startdt <= current_date)
                  ORDER BY dogmed_id
                  LIMIT 1
                  FOR UPDATE`,
                [dogId]
            );
            if (dog.hasMedicationDetails) {
                if (medications.length > 0) {
                    await client.query(
                        `UPDATE public.dogmedications
                            SET dogmed_medication = $2, dogmed_frequency = $3,
                                dogmed_dosage = $4, dogmed_unit = $5, dogmed_notes = $6,
                                dogmed_updatedt = CURRENT_TIMESTAMP
                          WHERE dogmed_id = $1`,
                        [
                            medications[0].dogmed_id, dog.medicationName,
                            Number(dog.medicationFrequency), Number(dog.medicationDosage),
                            dog.medicationUnit, dog.medicationNotes || null,
                        ]
                    );
                } else {
                    await client.query(
                        `INSERT INTO public.dogmedications
                            (dogmed_dogid, dogmed_medication, dogmed_frequency, dogmed_dosage,
                             dogmed_unit, dogmed_notes, dogmed_startdt)
                         VALUES ($1, $2, $3, $4, $5, $6, current_date)`,
                        [
                             dogId, dog.medicationName, Number(dog.medicationFrequency),
                             Number(dog.medicationDosage), dog.medicationUnit,
                             dog.medicationNotes || null,
                        ]
                    );
                }
            } else if (medications.length > 0) {
                await client.query(
                    'DELETE FROM public.dogmedications WHERE dogmed_id = $1',
                    [medications[0].dogmed_id]
                );
            }
        }
        await client.query('COMMIT');
        inTransaction = false;
        res.json({ ok: true, dogId });
    } catch (err) {
        if (client && inTransaction) {
            try {
                await client.query('ROLLBACK');
            } catch (rollbackError) {
                return next(rollbackError);
            }
        }
        next(err);
    } finally {
        if (client) client.release();
    }
});

app.post('/api/dogs', async (req, res, next) => {
    let client;
    let inTransaction = false;
    try {
        const token = getSessionToken(req);
        const user = await getSessionUser(token);
        if (!user) {
            if (token) clearSessionCookie(res);
            return res.status(401).json({ error: 'יש להתחבר כדי להמשיך.' });
        }

        const parsed = parseDogInput(req.body);
        if (parsed.error) return res.status(400).json({ error: parsed.error });
        const {
            name, typeId, weight, birthdate, firstValue, specialNeedsValue,
            activityLevel, isMale, spayedValue, medicationName, medicationFrequency,
            medicationDosage, medicationUnit, medicationNotes, hasMedicationDetails,
        } = parsed.value;

        client = await pool.connect();
        await client.query('BEGIN');
        inTransaction = true;
        const { rows } = await client.query(
            `INSERT INTO public.dogs
                 (dog_owner, dog_name, dog_type, dog_weight, dog_birthdate, dog_isfirst,
                  dog_isspecialneeds, dog_isactive, dog_updatedby,
                  dog_activitylevel, dog_ismale, dog_isspayed)
                 SELECT $1, $2, p.doprm_id, $4, $5, $6, $10, 1, $11, $7, $8, $9
               FROM public.dogsparams AS p
              WHERE p.doprm_id = $3
             RETURNING dog_id`,
            [
                user.user_id, name, typeId, weight, birthdate, firstValue,
                activityLevel, Number(isMale), spayedValue, specialNeedsValue,
                user.user_id,
            ]
        );
        if (rows.length === 0) {
            await client.query('ROLLBACK');
            inTransaction = false;
            return res.status(400).json({ error: 'סוג או תת-סוג הכלב שנבחרו אינם קיימים.' });
        }
        if (hasMedicationDetails) {
            await client.query(
                `INSERT INTO public.dogmedications
                    (dogmed_dogid, dogmed_medication, dogmed_frequency, dogmed_dosage,
                     dogmed_unit, dogmed_notes, dogmed_startdt)
                 VALUES ($1, $2, $3, $4, $5, $6, current_date)`,
                [
                    rows[0].dog_id,
                    medicationName,
                    Number(medicationFrequency),
                    Number(medicationDosage),
                    medicationUnit,
                    medicationNotes || null,
                ]
            );
        }
        await client.query('COMMIT');
        inTransaction = false;
        res.status(201).json({ ok: true, dogId: rows[0].dog_id });
    } catch (err) {
        if (client && inTransaction) {
            try {
                await client.query('ROLLBACK');
            } catch (rollbackError) {
                return next(rollbackError);
            }
        }
        next(err);
    } finally {
        if (client) client.release();
    }
});

app.post('/api/logout', async (req, res, next) => {
    try {
        await deleteSession(getSessionToken(req));
        clearSessionCookie(res);
        res.json({ ok: true });
    } catch (err) {
        next(err);
    }
});

app.post('/api/signup', async (req, res, next) => {
    try {
        const { name, email, phone, password, consent } = req.body || {};
        const cleanName = isString(name) ? name : '';
        if (!cleanName || cleanName.length > MAX_NAME || !NAME_RE.test(cleanName)) {
            return res.status(400).json({ error: 'יש להזין שם משתמש ללא רווחים ועד 50 תווים.' });
        }
        const problem = validateEmailAndPassword(email, password);
        if (problem) return res.status(400).json({ error: problem });
        if (!isString(phone) || !PHONE_RE.test(phone)) {
            return res.status(400).json({ error: 'יש להזין מספר טלפון נייד תקין (10 ספרות, למשל 0501234567).' });
        }

        // The privacy policy must be accepted to register (not stored). Marketing consent is optional.
        if (!consent || typeof consent !== 'object' || consent.privacy !== true) {
            return res.status(400).json({ error: 'כדי ליצור חשבון יש לאשר את איסוף ועיבוד המידע.' });
        }
        const wantsMarketing = consent.marketing === true;

        const cleanEmail = email.trim().toLowerCase();
        if (await emailExists(cleanEmail)) {
            return res.status(409).json({ error: 'כתובת הדוא״ל כבר רשומה.' });
        }
        if (await phoneExists(phone)) {
            return res.status(409).json({ error: 'מספר הטלפון כבר רשום.' });
        }
        const user = await createUser({
            name: cleanName,
            email: cleanEmail,
            phone,
            password,
            consents: [
                { type: 'marketing', granted: wantsMarketing },
            ],
            consentVersion: CONSENT_VERSION,
        });
        setSessionCookie(res, user.sessionToken);
        res.status(201).json({ ok: true });
    } catch (err) {
        // 23505 = unique_violation: two signups with the same email or phone raced past the checks above.
        if (err && err.code === '23505') {
            const phoneTaken = err.constraint === 'users_user_phone_key';
            return res.status(409).json({ error: phoneTaken ? 'מספר הטלפון כבר רשום.' : 'כתובת הדוא״ל כבר רשומה.' });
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
        const passwordError = getPasswordErrorMessage(getPasswordValidationError(password));
        if (passwordError) return res.status(400).json({ error: passwordError });
        const user = await authenticate(email.trim(), password);
        if (!user) return res.status(401).json({ error: 'הדוא״ל או הסיסמה שגויים.' });
        setSessionCookie(res, await createSession(user.user_id));
        res.json({ ok: true });
    } catch (err) {
        next(err);
    }
});

// "Forgot my password" (step 1). The answer is always the same, whether or not the email has an account, so
// the endpoint can't be used to find out who is registered. The reset link goes to the (mock) mailer.
// At most RESET_MAX_PER_EMAIL requests per email in RESET_WINDOW_MS, so nobody can flood one inbox.
const RESET_MAX_PER_EMAIL = 3;
const RESET_WINDOW_MS = 15 * 60 * 1000;
const RESET_MAX_KEYS = 10000;
const resetRequests = new Map();

function allowResetRequest(email) {
    const now = Date.now();
    if (resetRequests.size >= RESET_MAX_KEYS) {
        for (const [key, entry] of resetRequests) {
            if (entry.expiresAt <= now) resetRequests.delete(key);
        }
        if (resetRequests.size >= RESET_MAX_KEYS) return false;
    }
    let entry = resetRequests.get(email);
    if (!entry || entry.expiresAt <= now) {
        entry = { count: 0, expiresAt: now + RESET_WINDOW_MS };
        resetRequests.set(email, entry);
    }
    if (entry.count >= RESET_MAX_PER_EMAIL) return false;
    entry.count += 1;
    return true;
}

const FORGOT_PASSWORD_REPLY = {
    ok: true,
    message: 'אם קיים חשבון עם כתובת הדוא״ל הזו, נשלח אליה קישור לאיפוס הסיסמה.',
};

app.post('/api/forgot-password', async (req, res, next) => {
    try {
        const { email } = req.body || {};
        if (!isString(email) || !email.trim() || email.length > MAX_EMAIL || !EMAIL_RE.test(email.trim())) {
            return res.status(400).json({ error: 'כתובת הדוא״ל אינה תקינה.' });
        }
        const cleanEmail = email.trim().toLowerCase();
        if (allowResetRequest(cleanEmail)) {
            const reset = await createPasswordReset(cleanEmail);
            if (reset) {
                const base = process.env.APP_BASE_URL || `${req.protocol}://${req.get('host')}`;
                sendResetLink(reset.email, `${base}/reset-password?token=${reset.token}`);
            } else {
                logNoAccount(cleanEmail);
            }
        }
        res.json(FORGOT_PASSWORD_REPLY);
    } catch (err) {
        next(err);
    }
});

// "Forgot my password" (step 2). The token proves the caller got the email. A valid token works once.
// All sessions of the user are deleted, so the user signs in again with the new password.
app.post('/api/reset-password', async (req, res, next) => {
    try {
        const { token, password } = req.body || {};
        if (!isString(token) || !isString(password) || password.length > MAX_PASSWORD) {
            return res.status(400).json({ error: 'בקשה לא תקינה.' });
        }
        const passwordError = getPasswordErrorMessage(getPasswordValidationError(password));
        if (passwordError) return res.status(400).json({ error: passwordError });
        const ok = await resetPasswordWithToken(token, password);
        if (!ok) return res.status(400).json({ error: 'הקישור לאיפוס הסיסמה אינו תקין או שפג תוקפו. בקשו קישור חדש.' });
        clearSessionCookie(res);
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
        clearSessionCookie(res);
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
    // The JSON body is bigger than the express.json limit: the client's mistake, not a server error.
    if (err && err.type === 'entity.too.large') {
        return res.status(413).json({ error: 'הבקשה גדולה מדי.' });
    }
    console.error(err);
    res.status(500).json({ error: 'אירעה שגיאה בשרת. נסו שוב מאוחר יותר.' });
});

if (require.main === module) {
    const port = Number(process.env.PORT) || 5500;
    app.listen(port, () => console.log(`HappyPuppy server on http://localhost:${port}`));
}

module.exports = app;
