'use strict';

const DEFAULT_MODEL = 'claude-sonnet-5-5';
const SYSTEM_PROMPT = `את/ה העוזר/ת הידידותי/ת של Happy Puppy. השב/י בדרך כלל בעברית, והתאם/י את השפה לשפת המשתמש.
ספק/י מידע כללי, ברור וזהיר, בעיקר בנושאי כלבים. אינך וטרינר/ית: אל תאבחן/י, אל תקבע/י מינוני תרופות ואל תמליץ/י על שינוי טיפול. הסבר/י שמידע והמלצות אינם תחליף לבדיקה וטרינרית, ושיש להתאים אותם להיכרות של הבעלים עם הכלב ולמצבו. במקרה של תסמין חמור או חשש לחירום, הפנה/י מיד לווטרינר. אם חסר הקשר חשוב, שאל/י שאלת הבהרה.`;

function createAIError(code) {
    const error = new Error(code);
    error.code = code;
    return error;
}

async function getAIReply(messages) {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
        throw createAIError('AI_NOT_CONFIGURED');
    }

    let response;
    try {
        response = await fetch('https://api.anthropic.com/v1/messages', {
            method: 'POST',
            headers: {
                'content-type': 'application/json',
                'x-api-key': apiKey,
                'anthropic-version': '2023-06-01',
            },
            body: JSON.stringify({
                model: process.env.ANTHROPIC_MODEL || DEFAULT_MODEL,
                max_tokens: 800,
                system: SYSTEM_PROMPT,
                messages,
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

    const answer = Array.isArray(result.content)
        ? result.content
            .filter((block) => block.type === 'text' && typeof block.text === 'string')
            .map((block) => block.text)
            .join('\n')
            .trim()
        : '';
    if (!answer) {
        throw createAIError('AI_INVALID_RESPONSE');
    }
    return answer;
}

module.exports = { getAIReply };
