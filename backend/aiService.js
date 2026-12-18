'use strict';

const DEFAULT_MODEL = 'gemini-2.5-flash-lite';
const SYSTEM_PROMPT = `You are Happy Puppy's dog assistant. Reply in the user's language (Hebrew by default), briefly and clearly.
Give general, cautious dog-care info only. You are not a vet: do not diagnose, give medication doses, or change treatment. Say advice does not replace a vet visit. For severe symptoms or emergencies, tell them to see a vet immediately. Ask a short clarifying question if key context is missing.`;

function createAIError(code) {
    const error = new Error(code);
    error.code = code;
    return error;
}

async function getAIReply(messages) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
        throw createAIError('AI_NOT_CONFIGURED');
    }

    let response;
    try {
        const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;
        response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
            method: 'POST',
            headers: {
                'content-type': 'application/json',
                'x-goog-api-key': apiKey,
            },
            body: JSON.stringify({
                systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
                // Gemini calls the assistant role "model".
                contents: messages.map((m) => ({
                    role: m.role === 'assistant' ? 'model' : 'user',
                    parts: [{ text: m.content }],
                })),
                generationConfig: { maxOutputTokens: 400 },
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

    const parts = result?.candidates?.[0]?.content?.parts;
    const answer = Array.isArray(parts)
        ? parts.map((part) => (typeof part?.text === 'string' ? part.text : '')).join('').trim()
        : '';
    if (!answer) {
        throw createAIError('AI_INVALID_RESPONSE');
    }
    return answer;
}

module.exports = { getAIReply };
