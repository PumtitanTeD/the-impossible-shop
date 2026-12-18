# PostgreSQL migration plan — preparation only

> Historical plan from the SQLite preparation phase. Current Supabase commands are in [SUPABASE_MIGRATION.md](SUPABASE_MIGRATION.md).

The active SQLite provider and its four SQL migrations remain under `prisma/`. PostgreSQL has a **separate** `postgresql/schema.prisma`, `postgresql/prisma.config.ts`, `postgresql/migrations/20261018000100_initial/migration.sql` (generated offline by Prisma 7.10.1), and `20261018000200_integrity/migration.sql` (checks and ledger triggers). The histories are incompatible and must never be copied into one another. [Prisma's migration limitations](https://www.prisma.io/docs/orm/v7/prisma-migrate/understanding-prisma-migrate/limitations-and-known-issues) explicitly require provider-specific SQL migration histories.

## Rehearsal workflow

Run commands from `server/`. The present preparation has completed steps 1–4 and a SQLite-only replay. Steps 5–7 require an already available **empty localhost PostgreSQL test database**; this machine currently has no `psql`, `pg_ctl`, `postgres` command or PostgreSQL service.

1. Stop writes for a final cutover snapshot in a later phase. Take an SQLite online backup and verify it; keep the old DB intact.
2. `node scripts/audit-database.mjs backups/<snapshot>/dev.db` — fail if integrity, DC ledger, ownership, FK or Admin audit checks fail.
3. `node postgresql/scripts/export-sqlite.mjs backups/<snapshot>/dev.db backups/<transfer>` — export all 22 tables and a manifest to the ignored, access-controlled `backups/` directory. Never print data rows or hashes to logs.
4. `node postgresql/scripts/transform-export.mjs backups/<transfer>` — validate schema/record counts and emit a transactional PostgreSQL import SQL file. `node postgresql/scripts/roundtrip-sqlite.mjs backups/<transfer>` checks the transformation on a temporary SQLite DB; **this does not validate PostgreSQL**.
5. When a local PostgreSQL test server already exists, create a new empty DB whose name contains `test`. Set `PG_TEST_URL` in the current terminal (keep it out of files, shell history and logs). `node postgresql/scripts/import-local.mjs backups/<transfer>` refuses remote hosts and nonempty databases, deploys only the separate PostgreSQL migrations, imports data in one transaction, then runs verification.
6. `node postgresql/scripts/verify-postgres.mjs backups/<transfer>` independently compare all 22 table counts, Wallet/Ledger, nonnegative balances, ownership chain, listings, purchases, Admin audit, duplicate idempotency keys, and validated FKs. Run PostgreSQL-backed Backend integration tests before considering a switch.
7. Only in a separately authorized Production Setup phase, add the Prisma PostgreSQL runtime driver adapter/configuration, perform an application cutover rehearsal, freeze writes for the final delta, verify after cutover, and retain a tested rollback to the untouched SQLite snapshot. No cutover is authorized here.

`@prisma/adapter-pg` and `pg` are intentionally **not installed** in this step. Prisma 7 uses a driver adapter and a connection URL in the separate config for future PostgreSQL runtime/CLI work; see [Prisma PostgreSQL connector documentation](https://www.prisma.io/docs/orm/v7/core-concepts/supported-databases/postgresql). The current SQLite app continues to run normally.

## Failure policy

Do not import if the SQLite audit fails, table inventory differs, timestamps lack time zones, any Int exceeds 32-bit range, history order ties are ambiguous, export/SQL SHA-256 differs, or the target is not an empty localhost test DB. The importer never drops tables or overwrites existing data. A failed PostgreSQL rehearsal DB should be inspected or replaced deliberately; it is never used as the active Backend database.
