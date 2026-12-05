# App sessions

Database-backed sessions are used after signup and login. The server stores a
SHA-256 hash of a random session token in `public.app_sessions` and sends the
raw token only in an `HttpOnly`, `SameSite=Lax` cookie named
`happy_puppy_session`. The cookie is marked `Secure` in production and expires
after 30 days.

Signup writes the user, consents, and initial session in one database
transaction. Login creates a new session. Requests to `/app` and `/api/me`
require a valid, unexpired session; visiting `/` while signed in redirects to
`/app`. `POST /api/logout` revokes the current session and clears the cookie.

The initial `/app` screen welcomes the user and notes that the remaining
profile and dog details can be completed later. Those details are not collected
by the current screen.

## Database setup

`database_backup.sql` includes the `app_sessions` table. For a database that
has already been created, apply the migration once using the configured
PostgreSQL connection:

```sh
psql -f migrations/001_app_sessions.sql
```

The session token itself is never stored in the database. Sessions are removed
when users log out or are deleted. Expired sessions are cleaned up when a new
session is created.

| Column       | Type                                    | Meaning                                                |
|--------------|-----------------------------------------|--------------------------------------------------------|
| `token_hash` | `text NOT NULL`, primary key            | SHA-256 hash of the session token.                     |
| `user_id`    | `integer NOT NULL`                      | Owner; references `users(user_id)` with cascade delete. |
| `expires_at` | `timestamptz NOT NULL`                  | When the session stops being valid.                    |
| `created_at` | `timestamptz NOT NULL`, default `now()` | When the session was created.                          |
