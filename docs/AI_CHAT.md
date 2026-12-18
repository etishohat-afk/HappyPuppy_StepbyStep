# AI chat

The signed-in personal-plan and checklist pages include the floating AI chat button.

## Consent

The first time a user opens the chat, they must confirm the Hebrew disclaimer and
consent to sending questions to Google Gemini. The consent is saved in `public.userconsent`
(`cns_type = 'ai_usage'`, `cns_granted = 1`, `cns_version = 'ai-v1'`). From then on
the app asks the server (`GET /api/ai/consent`), sees it was granted and skips the
consent screen without briefly displaying it. The server also refuses chat questions (`403`) from a user who has
not consented, so the check cannot be bypassed from the browser.

## Conversations

Conversations are saved per user in `public.aiconversation` (title = start of the
first question, `aic_updatedt` = last activity) and `public.aimessage` (role
`user`/`assistant` and text). Both tables cascade-delete with the user.

In the chat header, **שיחה חדשה** starts an empty conversation and **שיחות קודמות**
lists the user's old conversations (newest first, up to 30). Choosing one loads its
messages and the user can keep writing in it.

| Route | Purpose |
|---|---|
| `GET /api/ai/consent` / `POST /api/ai/consent` | Read / record the AI consent. |
| `GET /api/ai/conversations` | List the user's conversations. |
| `GET /api/ai/conversations/:id` | Messages of one conversation (`404` if it is not the user's). |
| `POST /api/ai/chat` | Body `{ message, conversationId? }`. Without `conversationId` a new conversation is created. Returns `{ answer, conversationId }`. |

The server, not the browser, builds the history sent to the AI: only the last 6
saved messages of the conversation, plus the new question.

The backend sends chat messages to Google's Gemini API (`generateContent`). The `GEMINI_API_KEY` is read server-side and must not
be exposed in frontend code or committed to Git. Add the key to the existing
local `.env` file (do not overwrite other settings); `.env.example` shows the
required names. `GEMINI_MODEL` is optional and defaults to
`gemini-2.5-flash-lite`.

To keep token usage (and cost) low, the system prompt is short and in English,
the default model is the cheapest one, replies are capped at 400 tokens, and
only the last 6 messages of the conversation are sent with each question. A new
conversation is sent without any history.

The chat endpoints require a signed-in session. The chat route limits each IP
address to 20 requests per 15 minutes (optional env var `AI_RATE_LIMIT_MAX` changes the 20; a value that is not a positive whole number is ignored; the tests use it) and each message to 2,000 characters. The assistant is instructed to provide general information only and
not to diagnose or prescribe treatment.
