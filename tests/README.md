# Tests

Four layers. All DB-backed tests use a **separate Neon branch**, never the shared dev database.

| Layer | Folder | Needs DB | Run |
|---|---|---|---|
| Unit (password rules, hashing, AI provider calls) | `tests/unit` | no | `npm run test:unit` |
| Database (seed, SQL functions and procedures, constraints) | `tests/db` | test DB | `npm run test:db` |
| API (routes, sessions, validation, erasure) | `tests/api` | test DB | `npm run test:api` |
| End-to-end (Playwright, Chrome + Firefox) | `tests/e2e` | test DB | `npm run test:e2e` |

`npm test` runs unit, db and api.

## One-time setup

1. In Neon, create a branch used only for tests.
2. Copy `.env.test.example` to `.env.test` and put that branch's connection string in
   `TEST_DATABASE_URL`. (`.env.test` is gitignored.)
3. For the E2E tests: `npx playwright install chromium firefox`.

## How the test database works

Before each run, `tests/db/reset.js` drops the `public` schema and loads `database_backup.sql`
in full, as the Neon SQL Editor does. So every run also checks that the SQL file works on an
empty database. The reset lives in the test code, not in the SQL file (which has no `DROP`s).

Safety: the tests refuse to run if `TEST_DATABASE_URL` is missing or points at the same
database as `DATABASE_URL`.

For the Docker setup at the end: set `TEST_DATABASE_URL` to the Docker Postgres URL. Nothing
else changes.

## AI chat tests

- **No real AI calls.** Every AI test replaces `fetch` with a fake answer and uses a mock `GEMINI_API_KEY`,
  so nothing reaches Gemini and nothing costs money, even if your `.env` has a real key. Keep it that way.
- `tests/unit/ai-service.test.js` tests the call to the provider (request details, error codes).
- `tests/api/ai-chat.test.js` tests the chat routes: consent, conversations, input rules, provider
  errors and the conversation list. Most AI API tests live in this one file.
- **Why `tests/api/ai-chat-rate-limit.test.js` is a separate file:** the AI limit (20 requests per IP
  per 15 minutes) is kept in the server's memory, and each test file runs in its own process.
  That test uses up the whole limit on purpose, so it must not share a process with other AI tests.
  The other file sets `AI_RATE_LIMIT_MAX=1000` to avoid the limit. The rate-limit file tests the
  default of 20 and the env var itself. Its tests run in order and share one counter.
- Other limits kept in memory work the same way: a test that uses one up needs its own file.

## Dog status and dog journal tests

- `tests/db/dogstatus.test.js`: the view `dogstatus` (age level, weight level) with a mock breed row it
  creates and removes itself; also checks that `foodrecommendation` has a row for every level pair.
- `tests/db/journal.test.js`: the view `dogjournal` and the function `dogjournal_period()` (sources,
  detail texts, week / month / year boundaries, newest first, other dogs excluded, bad periods).
- `tests/db/dogaccess.test.js`: the table `dogaccess` (allowed roles, one share per dog and user, foreign keys,
  cascades) and the function `hand_over_dogs` (oldest co-owner takes over; sitters and sole owners untouched).
- `tests/db/erasure.test.js`: user erasure (`erase_user` procedure for an existing user and its log row, `reapply_erasures()`
  after a restore, including a co-owned dog being kept) and the constraints / cascades of `dogtraininglog`
  (completed 0 / 1, one row per dog and training), dog deletion and the AI chat tables.
- `tests/db/reminders.test.js`: reminder catalogue seed, required columns, no user ID, foreign keys and
  schedule/target constraints.
- `tests/api/reminders.test.js`: reminder access for dog-sharing users, create/list/delete validation,
  per-user "not done" acknowledgements, shared completion and the personal-plan update timestamp.
- `tests/e2e/reminders.spec.js`: mobile reminder navigation, create, styled delete confirmation, AI link,
  reminder responses and side-menu access.
- E2E (`requirements.spec.js`, group "Dog sharing"): the share dialog, a sitter's view and checklist, remove buttons
  only for sitters, co-owner rights, and the co-owner taking over when the owner gives up the dog.
- `tests/api/dog-sharing.test.js`: sharing a dog as co-owner or sitter (roles and validation, what each role may do,
  nobody can remove an owner, leaving a dog, the oldest co-owner becomes owner, a dog is never left without an owner,
  also when an account is deleted).
- `tests/api/journal-export.test.js`: `GET /api/dogs/:dogId/journal` (JSON for the screen),
  `GET /api/dogs/:dogId/journal/export` (CSV file), and the `/app/journal` page (login, ownership, bad input).
- `tests/unit/csv.test.js`: `backend/csv.js` (quoting, BOM, CRLF, formula protection).
- E2E (`requirements.spec.js`, group "5.3 Dog journal screen"): opening the screen, period choice, table, CSV
  download, error messages, expired session. Not covered in E2E: logout and most side-menu items on the
  journal page, and the unsaved-changes questions when leaving to the journal.

## CI (GitHub Actions)

`.github/workflows/tests.yml` runs `npm run test:unit` on every pull request and on every push to `main`.
The unit tests need no database and no secrets. The DB, API and E2E suites are not in CI yet: they need a
PostgreSQL database that they may wipe (`TEST_DATABASE_URL`).

## Spec traceability

`tests/e2e/requirements.spec.js` has one test per functional requirement (spec chapter 5),
named by its ID (e.g. `5.1.1 ...`). Requirements the app doesn't implement yet are marked
`fixme` and show as skipped, so the report lists what is still missing. When you build a
feature, replace its `fixme` entry with a real test.
