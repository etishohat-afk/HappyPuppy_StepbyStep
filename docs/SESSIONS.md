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

After signup, `/app?setup=dog` welcomes the new user by name and collects their
dog's details. Dog type and subtype options come from `public.dogsparams`; the
selected subtype row's `doprm_id` is stored in `dogs.dog_type`. The server sets
the owner from the signed-in user, uses the database default for `dog_updatedt`,
and sets `dog_isactive` to `1`. Sign-in continues to open the existing app home.

The dog form requires a name, type, subtype, weight, birthdate, activity level,
and sex. Optional checkboxes default to `0`. `dog_activitylevel` is required in
both the form and `database_backup.sql`.

## Database setup

`database_backup.sql` includes the `app_sessions` table. Load it into a clean
database; there is no separate migration.

The session token itself is never stored in the database. Sessions are removed
when users log out or are deleted. Expired sessions are cleaned up when a new
session is created.

| Column       | Type                                    | Meaning                                                |
|--------------|-----------------------------------------|--------------------------------------------------------|
| `token_hash` | `text NOT NULL`, primary key            | SHA-256 hash of the session token.                     |
| `user_id`    | `integer NOT NULL`                      | Owner; references `users(user_id)` with cascade delete. |
| `expires_at` | `timestamptz NOT NULL`                  | When the session stops being valid.                    |
| `created_at` | `timestamptz NOT NULL`, default `now()` | When the session was created.                          |
