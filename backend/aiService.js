'use strict';

const DEFAULT_MODEL = 'gpt-4.1-nano';
const SYSTEM_PROMPT = `You are Happy Puppy's dog assistant. Reply in the user's language (Hebrew by default), briefly and clearly.
Give general, cautious dog-care info only. You are not a vet: do not diagnose, give medication doses, or change treatment. Say advice does not replace a vet visit. For severe symptoms or emergencies, tell them to see a vet immediately. Ask a short clarifying question if key context is missing.`;

function createAIError(code) {
    const error = new Error(code);
    error.code = code;
    return error;
}

async function getAIReply(messages) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
        throw createAIError('AI_NOT_CONFIGURED');
    }

    let response;
    try {
        response = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: {
                'content-type': 'application/json',
                authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
                model: process.env.OPENAI_MODEL || DEFAULT_MODEL,
                max_completion_tokens: 400,
                messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...messages],
            }),
            signal: AbortSignal.timeout(30_000),
        });
    } catch (error) {
        throw createAIError(error.name === 'TimeoutError' ? 'AI_TIMEOUT' : 'AI_CONNECTION_ERROR');
    }

    if (!response.ok) {
        const code = response.status === 429
            ? 'AI_PROVIDER_RATE_LIMIT'
            : response.status === 401 || response.status === 403
                ? 'AI_AUTH_ERROR'
                : 'AI_PROVIDER_ERROR';
        throw createAIError(code);
    }

    let result;
    try {
        result = await response.json();
    } catch {
        throw createAIError('AI_INVALID_RESPONSE');
    }

    const content = result?.choices?.[0]?.message?.content;
    const answer = typeof content === 'string' ? content.trim() : '';
    if (!answer) {
        throw createAIError('AI_INVALID_RESPONSE');
    }
    return answer;
}

module.exports = { getAIReply };
