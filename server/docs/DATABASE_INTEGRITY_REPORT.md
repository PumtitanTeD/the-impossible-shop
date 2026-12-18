# Database integrity and backup report — 2026-10-18

> Historical SQLite integrity report. Current Supabase verification steps are in [SUPABASE_MIGRATION.md](SUPABASE_MIGRATION.md).

## PostgreSQL preparation re-audit (same date, separate snapshot)

New online snapshot: `backups/2026-10-18-postgresql-preparation/dev.db` (421,888 bytes; SHA-256 `d6ed891511b69d7c1ad2b01e46df2c9a09a2ee5a98e6ca1674667f17fa3b7036`). A restore to the new file `restore-rehearsal.db` passed the same checks without replacing the active DB. Source, backup and restore had matching counts: User 6, Product 20, Wallet 6, WalletTransaction 8, OwnershipEvent 20, Session 3, AdminAuditLog 2.

`scripts/audit-database.mjs` now additionally checks running ledger balances, complete ownership event chains, negative/over-limit Wallets, and the previous aggregate/FK/listing/purchase/Admin audit/idempotency checks. On the active DB, snapshot and restored copy: SQLite integrity `ok`; foreign-key violations, negative Wallets, balance mismatches, ledger sequence mismatches, owner/history mismatches, ownership chain mismatches, active listing mismatches, purchase linkage mismatches, Admin audit mismatches, and duplicate idempotency hashes were **all 0**. Four SQLite migrations remain applied and current. The source has 70 indexes including SQLite automatic indexes and 2 immutable-ledger triggers.

Transfer-specific checks: 22-table snapshot export = 100 rows; generated SQL replayed into a fresh migrated SQLite copy with all normalized fields and counts equal, all integrity mismatches 0. A separate seeded fixture included one purchase and one Admin DC adjustment and passed the same offline path (82 rows). **No PostgreSQL database test was run**, so PostgreSQL FK, check and trigger execution remains unverified.

See `DATABASE_AUDIT.md`, `DATABASE_BACKUP_RESTORE.md`, `DATA_MIGRATION_MAPPING.md` and `DATABASE_READINESS.md` for scope, mapping and remaining gates.

## Development database (read-only audit)

Run from `server/`: `node scripts/audit-database.mjs` and `node node_modules/prisma/build/index.js migrate status`.

| Check | Result |
|---|---:|
| SQLite `integrity_check` | ok |
| `foreign_key_check` violations | 0 |
| Applied / available migrations | 4 / 4, up to date |
| Users / Products / Wallets | 6 / 20 / 6 |
| Ledger / Purchases / Ownership events | 8 / 0 / 20 |
| SQLite indexes (including automatic) | 70 |
| Immutable WalletTransaction triggers | 2 |
| Wallet balance vs sum of ledger deltas | 0 mismatches |
| Product owner vs latest ownership event | 0 mismatches |
| Active listing vs current owner/status | 0 mismatches |
| Purchase vs debit/credit/event | 0 mismatches |
| Admin adjustment vs audit record | 0 mismatches |
| Duplicate idempotency key hashes | 0 |

Migration DDL defines primary/foreign keys, unique keys for product listing and per-user social records, check constraints for nonnegative wallet and positive prices, and append-only ledger triggers. API purchase/admin adjustment transactions use one SQLite transaction; isolated failure-injection tests confirm rollback. Seed idempotency is tested by re-running `seedDatabase` on a temporary test DB without increasing initial catalog/grants. No development seed or migration was run against real data during this audit.

## Backup and recovery

Before Backend edits, SQLite's online backup API copied `prisma/dev.db` to `backups/2026-10-18-security-audit/dev.db` (421,888 bytes). Both source and backup returned integrity `ok` and 6 users. `node scripts/audit-database.mjs backups/2026-10-18-security-audit/dev.db` also passed. The backup was deserialized into a separate **in-memory** SQLite database: integrity `ok`, foreign-key violations 0, users 6, products 20, ledger 8.

For a later disk recovery, stop the Backend process, copy the selected validated backup to a **new** database path, set `DATABASE_URL=file:<absolute-path>` and run `node scripts/audit-database.mjs <absolute-path>` before serving traffic. Keep the original DB and backup until the recovered application is verified. Disk replacement and full restart recovery were not performed here to preserve current user data.

The synthetic 100/1,000/10,000 benchmark DB passed the same consistency audit after concurrent purchase. The script uses only disposable OS temporary data.
