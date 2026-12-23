# Database

A migration is a file that creates or changes the tables, so that a new, empty database gets the ones the server needs.
`migrations/` holds them; `pnpm --filter @mu/server migrate` runs those the database does not have yet, in the order of
their names.

- One file per migration: `<4 digits>-<what>.ts`, exporting `up({ sequelize, transaction })`. It runs in one
  transaction, is safe to run again (`IF NOT EXISTS`) and is never edited after it reached `main`.
- `0001` to `0009` belong to the platform. The tables of the modules start at `0010`.
- Each business module owns one PostgreSQL schema named like the module; tables and columns are `snake_case`.
- The tests in `test/database/` run on a disposable PostgreSQL 18: `pnpm --filter @mu/server test:db`.
