# HappyPuppy – Notes for AI assistants

## About this project

This is a **course project**, not a real production app. It will be presented in
class, so the data does not need to be accurate or complete.

- Mock or placeholder data (breed weights, recommendation texts, demo rows) is
  fine and **preferred over empty tables**. Fill tables with plausible demo values
  instead of leaving them empty.
- Don't spend effort on medical, veterinary or nutritional accuracy. Mark made-up
  values as mock/placeholder in a comment.
- Keep things simple and easy to explain in a presentation.
- This application is aimed to work on mobile phones. Treat mobile phone
  layouts and touch-friendly interactions as the primary design and testing target.

## Tests

- For every code change, add at least one relevant automated test (or more when
  needed) under the project's existing `tests/` folder. Tests should verify the
  behavior changed, not merely repeat implementation details.
- Run the relevant tests after making the change.
- If adding a meaningful test is not possible or would be unusually difficult or
  complicated, stop and ask me before proceeding. Explain why a test cannot be
  added and ask how I want to proceed.

## database_backup.sql

This file is the single source of truth for the database schema and seed data.

How it is used:
- It is run in full, over and over, on a clean (empty) Neon database. Every
  teammate develops against Neon this way until the end of the project.
- At the end of the project the whole app is loaded into local Docker for the
  class presentation.

Rules:
- **Must run on an empty database from start to finish.** Do not assume any
  existing objects. Do not add `DROP`/cleanup statements unless asked.
- **No psql-only syntax.** It is executed in the Neon SQL Editor. Do not use
  `COPY ... FROM stdin`, the `\.` terminator, or any `\` meta-command.
  Use `INSERT` statements for data.
- **No `migrations/` folder and no separate patch files.** Schema changes go
  directly into `database_backup.sql`. (A previous migration was deliberately
  folded into it.)
- **Keep the existing structure:** types, tables, data, then constraints and
  foreign keys. Always schema-qualify objects as `public.<name>`. The file sets
  an empty `search_path`, so unqualified names will fail.
- **Keep the file UTF-8.** It contains Hebrew text, which was once corrupted by
  a wrong encoding. Do not re-save it in another encoding or "fix" Hebrew text,
  including spacing, unless asked.
- **Keep dependencies in order.** A foreign key must come after the table it
  references.
- **Keep everything in sync.** When you change a table or column, update the
  backend code that uses it and the related docs in `docs/` in the same change.
- Features that are not part of the presentation can be written as a SQL comment
  (marked `NOT IMPLEMENTED`, as was done for special conditions) instead of created.
- Do not paste real credentials or personal data into this file.

## Git

Do not commit, push, create branches, or open PRs unless explicitly asked.
