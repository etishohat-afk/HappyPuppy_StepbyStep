# Tests

Four layers. All DB-backed tests use a **separate Neon branch**, never the shared dev database.

| Layer | Folder | Needs DB | Run |
|---|---|---|---|
| Unit (password rules, hashing) | `tests/unit` | no | `npm run test:unit` |
| Database (seed, SQL functions, constraints) | `tests/db` | test DB | `npm run test:db` |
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

## Spec traceability

`tests/e2e/requirements.spec.js` has one test per functional requirement (spec chapter 5),
named by its ID (e.g. `5.1.1 ...`). Requirements the app doesn't implement yet are marked
`fixme` and show as skipped, so the report lists what is still missing. When you build a
feature, replace its `fixme` entry with a real test.
