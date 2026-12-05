BEGIN;

CREATE TABLE IF NOT EXISTS public.app_sessions (
    token_hash text PRIMARY KEY,
    user_id integer NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS app_sessions_user_id_idx
    ON public.app_sessions (user_id);
CREATE INDEX IF NOT EXISTS app_sessions_expires_at_idx
    ON public.app_sessions (expires_at);

COMMIT;
