'use strict';

const path = require('path');
const express = require('express');
const {
    createUser, emailExists, phoneExists, authenticate, eraseAccount, getPasswordValidationError,
    createSession, getSessionUser, deleteSession, SESSION_LIFETIME_MS, pool,
} = require('./passwordService');
const { getAIReply } = require('./aiService');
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
for (const file of ['index.css', 'index.js', 'app.js', 'ai-chat.js', 'Puf1.png', 'Puf1-cartoon.svg', 'AI_dog.jpg']) {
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
const AI_MAX_REQUESTS_PER_WINDOW = 20;
const AI_MAX_RATE_LIMIT_KEYS = 5000;
const aiRateLimits = new Map();

const isString = (v) => typeof v === 'string';

// Conversation ids are positive integers that fit the integer column; anything else gives null.
function parseConversationId(value) {
    const id = typeof value === 'string' && /^\d{1,9}$/.test(value) ? Number(value) : value;
    return Number.isInteger(id) && id > 0 && id <= 2147483647 ? id : null;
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
    if (rateLimit.count >= AI_MAX_REQUESTS_PER_WINDOW) {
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
        res.json({ user: { name: user.user_name } });
    } catch (err) {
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

app.get('/api/dogs', async (req, res, next) => {
    try {
        const token = getSessionToken(req);
        const user = await getSessionUser(token);
        res.set('Cache-Control', 'no-store');
        if (!user) {
            if (token) clearSessionCookie(res);
            return res.status(401).json({ error: 'יש להתחבר כדי להמשיך.' });
        }

        const { rows } = await pool.query(
            `SELECT dog_id AS id, dog_name AS name
               FROM public.dogs
              WHERE dog_owner = $1
              ORDER BY dog_name, dog_id`,
            [user.user_id]
        );
        res.json({ dogs: rows });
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
                    d.dog_isspecialneeds AS has_special_needs, d.dog_ismale AS is_male,
                    d.dog_isspayed AS is_spayed, p.doprm_type AS type,
                    p.doprm_subtype AS subtype, s.age_months, s.age_level,
                    s.age_name, s.weight_level, f.forec_recommend AS food_and_feeding
               FROM public.dogs AS d
               JOIN public.dogsparams AS p ON p.doprm_id = d.dog_type
               JOIN public.dogstatus AS s ON s.dog_id = d.dog_id
               LEFT JOIN public.foodrecommendation AS f
                 ON f.forec_agelevel = s.age_level AND f.forec_weightlevel = s.weight_level
              WHERE d.dog_id = $1 AND d.dog_owner = $2`,
            [dogId, user.user_id]
        );
        if (dogRows.length === 0) {
            return res.status(404).json({ error: 'לא נמצאה תוכנית לכלב הזה.' });
        }

        const dog = dogRows[0];
        const [activitiesResult, trainingResult] = await Promise.all([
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
        ]);

        res.json({
            dog,
            activities: activitiesResult.rows,
            training: trainingResult.rows,
        });
    } catch (err) {
        next(err);
    }
});

app.post('/api/dogs', async (req, res, next) => {
    try {
        const token = getSessionToken(req);
        const user = await getSessionUser(token);
        if (!user) {
            if (token) clearSessionCookie(res);
            return res.status(401).json({ error: 'יש להתחבר כדי להמשיך.' });
        }

        const {
            name, typeId, weight, birthdate, isFirst, hasSpecialNeeds, activityLevel, isMale, isSpayed,
        } = req.body || {};
        const cleanName = isString(name) ? name.trim() : '';
        if (!cleanName || cleanName.length > 15) {
            return res.status(400).json({ error: 'יש להזין שם כלב באורך של 1 עד 15 תווים.' });
        }
        if (!Number.isSafeInteger(typeId) || typeId < 1) {
            return res.status(400).json({ error: 'יש לבחור סוג ותת-סוג כלב.' });
        }
        if (!isString(weight) || !/^(?:0|[1-9]\d?)(?:\.\d{1,2})?$/.test(weight) || Number(weight) <= 0) {
            return res.status(400).json({ error: 'יש להזין משקל תקין בין 0.01 ל-99.99 ק״ג.' });
        }
        if (!isString(birthdate) || !/^\d{4}-\d{2}-\d{2}$/.test(birthdate)) {
            return res.status(400).json({ error: 'יש להזין תאריך לידה תקין.' });
        }
        const parsedBirthdate = new Date(`${birthdate}T00:00:00.000Z`);
        if (Number.isNaN(parsedBirthdate.getTime())
            || parsedBirthdate.toISOString().slice(0, 10) !== birthdate
            || birthdate > new Date().toISOString().slice(0, 10)) {
            return res.status(400).json({ error: 'תאריך הלידה אינו תקין או שהוא בעתיד.' });
        }
        const optionalBoolean = (value) => value === undefined ? 0
            : typeof value === 'boolean' ? Number(value) : null;
        const firstValue = optionalBoolean(isFirst);
        const specialNeedsValue = optionalBoolean(hasSpecialNeeds);
        const spayedValue = optionalBoolean(isSpayed);
        if (firstValue === null || specialNeedsValue === null || spayedValue === null) {
            return res.status(400).json({ error: 'אחד מערכי תיבות הסימון אינו תקין.' });
        }
        if (!Number.isInteger(activityLevel) || activityLevel < 1 || activityLevel > 3) {
            return res.status(400).json({ error: 'יש לבחור רמת פעילות.' });
        }
        if (typeof isMale !== 'boolean') {
            return res.status(400).json({ error: 'יש לבחור זכר או נקבה.' });
        }

        const { rows } = await pool.query(
            `INSERT INTO public.dogs
                 (dog_owner, dog_name, dog_type, dog_weight, dog_birthdate, dog_isfirst,
                  dog_isspecialneeds, dog_isactive, dog_activitylevel, dog_ismale, dog_isspayed)
             SELECT $1, $2, p.doprm_id, $4, $5, $6, $7, 1, $8, $9, $10
               FROM public.dogsparams AS p
              WHERE p.doprm_id = $3
             RETURNING dog_id`,
            [
                user.user_id, cleanName, typeId, weight, birthdate, firstValue,
                specialNeedsValue, activityLevel, Number(isMale), spayedValue,
            ]
        );
        if (rows.length === 0) {
            return res.status(400).json({ error: 'סוג או תת-סוג הכלב שנבחרו אינם קיימים.' });
        }
        res.status(201).json({ ok: true, dogId: rows[0].dog_id });
    } catch (err) {
        next(err);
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
    console.error(err);
    res.status(500).json({ error: 'אירעה שגיאה בשרת. נסו שוב מאוחר יותר.' });
});

if (require.main === module) {
    const port = Number(process.env.PORT) || 5500;
    app.listen(port, () => console.log(`HappyPuppy server on http://localhost:${port}`));
}

module.exports = app;
