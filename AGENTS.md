# HappyPuppy – Notes for AI assistants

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
- Do not paste real credentials or personal data into this file.

## Git

Do not commit, push, create branches, or open PRs unless explicitly asked.
