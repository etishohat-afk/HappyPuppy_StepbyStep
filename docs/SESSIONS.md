# The `app_sessions` table

> ## ⚠️ STATUS: NOT IMPLEMENTED — SESSIONS DO NOT WORK
>
> The `app_sessions` table is **commented out** in `database_backup.sql`, so it
> is **not part of the database schema** and is not created when the dump is
> loaded. No code uses it either. As of now:
>
> - The table does not exist in the database.
> - Nothing creates a session row (no login code writes to it).
> - Nothing reads it (no code checks whether a user is logged in).
> - Nothing deletes it (there is no logout).
> - `backend/server.js` has `POST /api/signup` and `POST /api/login`. Login only
>   **checks the email and password** and answers success or failure. It does
>   not create a session, set a cookie, or remember the user afterwards.
> - Signup creates the user but does not log them in.
>
> **Result: users can sign up and the server can verify a password, but nobody
> stays logged in.** There is no logout and nothing protected. Do not assume
> that users stay logged in. To enable sessions later, uncomment the `app_sessions`
> blocks in `database_backup.sql` (search for `app_sessions`), write the server
> code, and update this status.

## What it is

`public.app_sessions` is the **planned** table that would store one row per
logged-in browser session. Its definition is kept, commented out, in
`database_backup.sql`. The table below describes that planned design.

| Column       | Type                                   | Meaning                                              |
|--------------|----------------------------------------|------------------------------------------------------|
| `token_hash` | `text NOT NULL`, primary key           | SHA-256 hash of the session token (never the token). |
| `user_id`    | `bigint NOT NULL`                      | Owner. References `users(id)`, `ON DELETE CASCADE`.  |
| `expires_at` | `timestamptz NOT NULL`                 | When the session stops being valid.                  |
| `created_at` | `timestamptz NOT NULL`, default `now()`| When the session was created.                        |

Note: the foreign key points at `users.id` (the `bigint` column), not
`users.user_id`.

## Why we need it

A password check only proves who the user is at the moment they log in. HTTP is
stateless, so on the next request the server has no memory of that login. A
session is how the server remembers it.

1. On login the server creates a random token and stores its **hash** in
   `app_sessions` with the user id and an expiry.
2. The raw token is sent to the browser as an `HttpOnly` cookie.
3. On each later request the server hashes the cookie value and looks it up. If
   the row exists and `expires_at > now()`, the user is logged in.
4. On logout the row is deleted, so the session ends immediately.

Benefits:
- **Real logout / revocation**: delete the row and the session is dead. This is
  also how "log out everywhere" and "log out after password change" work.
- **Safe if the database leaks**: only hashes are stored, so they cannot be
  used as cookies.
- **Controlled lifetime**: expiry is decided and enforced on the server.

## Costs

- One primary-key lookup per authenticated request (negligible at this scale).
- Expired rows must be cleaned up, for example
  `DELETE FROM app_sessions WHERE expires_at < now();` on login.
- Suggested indexes (not in the dump): `user_id` and `expires_at`.

## Running the app without it

This is the current state. The table is commented out in the dump and no code
uses it, so you can load the dump and run everything that exists now without
any session setup.

Without sessions, login can only **check a password** (`authenticate()` in
`backend/passwordService.js`). The server will not remember the user between
requests, so there is no real "logged in" state, no logout, and nothing
protected can be built on top of it.

If the login/signup server is built later without sessions, the server simply
skips the session insert at login and the lookup on requests. The dump needs no
change, because the table is already commented out.

To turn sessions on later, uncomment the four `app_sessions` blocks in
`database_backup.sql` (`CREATE TABLE`, `COPY`, primary key, foreign key).

For anything beyond a demo, keep sessions. A stateless alternative (such as a
signed JWT cookie) cannot be revoked before it expires unless you add a
deny-list, which is a table again.
