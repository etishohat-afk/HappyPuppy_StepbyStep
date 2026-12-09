# AI chat

Only the signed-in app includes the floating AI chat button. Before the first
chat in a page visit, the user must confirm the Hebrew disclaimer and consent
to sending questions to Anthropic. Closing the chat does not remove the
floating button; the conversation remains in browser memory until the page is
left or refreshed.

The backend sends chat messages to Anthropic's Messages API. It does not save
the chat transcript. The `ANTHROPIC_API_KEY` is read server-side and must not
be exposed in frontend code or committed to Git. Add the key to the existing
local `.env` file (do not overwrite other settings); `.env.example` shows the
required names. `ANTHROPIC_MODEL` is optional and defaults to
`claude-sonnet-5-5`.

The chat endpoint requires a signed-in session, limits each IP address to 20
requests per 15 minutes, and bounds the length of requests and conversation
history. The assistant is instructed to provide general information only and
not to diagnose or prescribe treatment.
