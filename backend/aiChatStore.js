'use strict';

// Database access for the AI chat: the user's consent and the saved conversations.
// Tables: userconsent (type 'ai_usage'), aiconversation, aimessage (see database_backup.sql).
const { pool } = require('./passwordService');

const AI_CONSENT_TYPE = 'ai_usage';
// Version of the consent text shown in the chat. Bump it when the wording changes.
const AI_CONSENT_VERSION = 'ai-v1';
// Only the last messages are sent to the AI with a new question, to keep token use low.
const AI_HISTORY_LIMIT = 6;
const MAX_TITLE_LENGTH = 60;
const MAX_LISTED_CONVERSATIONS = 30;

// The latest consent row per user and type is the current state.
async function hasAIConsent(userId) {
    const { rows } = await pool.query(
        `SELECT cns_granted FROM public.userconsent
          WHERE cns_userid = $1 AND cns_type = $2
          ORDER BY cns_dt DESC, cns_id DESC LIMIT 1`,
        [userId, AI_CONSENT_TYPE]
    );
    return rows.length > 0 && rows[0].cns_granted === 1;
}

async function recordAIConsent(userId) {
    if (await hasAIConsent(userId)) return;
    await pool.query(
        `INSERT INTO public.userconsent (cns_userid, cns_type, cns_granted, cns_version)
         VALUES ($1, $2, 1, $3)`,
        [userId, AI_CONSENT_TYPE, AI_CONSENT_VERSION]
    );
}

async function listConversations(userId) {
    const { rows } = await pool.query(
        `SELECT aic_id AS id, aic_title AS title, aic_updatedt AS "updatedAt"
           FROM public.aiconversation
          WHERE aic_userid = $1
          ORDER BY aic_updatedt DESC, aic_id DESC
          LIMIT $2`,
        [userId, MAX_LISTED_CONVERSATIONS]
    );
    return rows;
}

// Returns null when the conversation does not exist or belongs to another user.
async function getConversation(userId, conversationId) {
    const { rows } = await pool.query(
        'SELECT aic_id FROM public.aiconversation WHERE aic_id = $1 AND aic_userid = $2',
        [conversationId, userId]
    );
    if (rows.length === 0) return null;
    const messages = await pool.query(
        `SELECT aimsg_role AS role, aimsg_content AS content
           FROM public.aimessage WHERE aimsg_convid = $1 ORDER BY aimsg_id`,
        [conversationId]
    );
    return { id: conversationId, messages: messages.rows };
}

// The last messages of a conversation, oldest first, to send to the AI as context.
async function getRecentMessages(conversationId) {
    const { rows } = await pool.query(
        `SELECT role, content FROM (
             SELECT aimsg_id, aimsg_role AS role, aimsg_content AS content
               FROM public.aimessage WHERE aimsg_convid = $1
              ORDER BY aimsg_id DESC LIMIT $2
         ) recent ORDER BY aimsg_id`,
        [conversationId, AI_HISTORY_LIMIT]
    );
    // The history must start with a user message.
    while (rows.length > 0 && rows[0].role !== 'user') rows.shift();
    return rows;
}

// Saves a question and its answer. A new conversation is created when conversationId is null.
// Returns the conversation id. Both messages are saved together or not at all.
async function saveExchange(userId, conversationId, question, answer) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        let id = conversationId;
        if (id === null) {
            const title = question.replace(/\s+/g, ' ').slice(0, MAX_TITLE_LENGTH);
            const created = await client.query(
                'INSERT INTO public.aiconversation (aic_userid, aic_title) VALUES ($1, $2) RETURNING aic_id',
                [userId, title]
            );
            id = created.rows[0].aic_id;
        } else {
            await client.query('UPDATE public.aiconversation SET aic_updatedt = now() WHERE aic_id = $1', [id]);
        }
        await client.query(
            `INSERT INTO public.aimessage (aimsg_convid, aimsg_role, aimsg_content)
             VALUES ($1, 'user', $2), ($1, 'assistant', $3)`,
            [id, question, answer]
        );
        await client.query('COMMIT');
        return id;
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
    } finally {
        client.release();
    }
}

module.exports = {
    hasAIConsent, recordAIConsent, listConversations, getConversation, getRecentMessages, saveExchange,
};
