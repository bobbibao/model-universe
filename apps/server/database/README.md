# Database

`migrations/` holds the umzug migrations, run in file name order by `pnpm --filter @mu/server migrate`.

- One file per migration: `<4 digits>-<what>.ts`, exporting `up({ sequelize, transaction })`. It runs in one
  transaction, is safe to run again (`IF NOT EXISTS`) and is never edited after it reached `main`.
- `0001` to `0009` belong to the foundations and the `sales/payments` reference module. Other modules start at `0010`.
- Each business module owns one PostgreSQL schema named like the module; tables and columns are `snake_case`.
- Tests are `*.db.test.ts` and run on a disposable PostgreSQL 18: `pnpm --filter @mu/server test:db`.

`load/` copies a restored dump of the old shop into a migrated, empty database, and commits only when row counts,
checksums, money figures and sequences are equal (`docs/MAPPING.md` says what goes where):
`DATABASE_URL=<new> pnpm --filter @mu/server load --source <old> [--replace]`. `--replace` rebuilds the new schemas first
and is refused once the new system has written data of its own. If the load then stops, the new database is left
empty: run it again.
