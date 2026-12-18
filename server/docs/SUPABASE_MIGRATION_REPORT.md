# OVL111 Supabase PostgreSQL cutover report

Date: 2026-10-18 (Asia/Bangkok)

## Result: PASS WITH WARNINGS

The localhost Backend now uses Supabase PostgreSQL as its primary database. The original SQLite database, its migration history and a consistent online snapshot remain intact. No Frontend file was changed; no service was deployed. Supabase is used only as PostgreSQL, with the existing Fastify authentication and sessions.

## Migration evidence

| Check | Result |
| --- | --- |
| SQLite online snapshot | `backups/2026-10-18-supabase-cutover/dev.db`, 421,888 bytes, SHA-256 `D6ED891511B69D7C1AD2B01E46DF2C9A09A2EE5A98E6CA1674667F17FA3B7036` |
| SQLite snapshot integrity | `integrity_check=ok`, broken foreign keys = 0; 6 users, 20 products, 6 wallets, 8 ledger rows, 20 ownership events |
| PostgreSQL schema | Prisma 7.10.1 schema validated; 3 separate PostgreSQL migrations applied; 22 application tables present |
| Transfer | 22 tables, 96 rows imported in one transaction; exact row comparison passed before QA writes |
| Ephemeral credentials | 3 Sessions and 1 one-time token omitted deliberately; users must log in again |
| Security of Supabase tables | RLS enabled and `anon`/`authenticated` table grants absent on all 22 application tables |
| Current connection | `npm run db:check` → `connection:ok`, 22/22 tables, migration history present |
| Current integrity | `npm run db:audit` → 12/12 mismatch categories at zero after QA writes |

The live audit checks negative wallets, wallet/ledger totals and sequence, product owner/history, ownership chain, active listings, purchase ledger, Admin adjustment/audit, duplicate idempotency hashes, foreign keys, RLS and exposed table grants.

## Backend tests

| Test | Result |
| --- | --- |
| `npm run typecheck` | PASS |
| `npm run build` | PASS |
| `npm test` | 35 passed, 0 failed (4 test files, isolated SQLite regression) |
| `node --test postgresql/scripts/transfer-model.test.mjs` | 5 passed, 0 failed |
| Real Supabase read API | `/health`, `/markets`, `/products?limit=100`, `/openapi.json` returned HTTP 200; live HTTP showed database `ok`, 4 markets and 20 active products |
| Real Supabase write integration | 49 checks passed, 0 failed; repeated with strict HTTP 409 assertion for the losing concurrent buyer |
| Concurrency and rollback | Exactly one of two buyers won; 4 concurrent Admin credits produced the exact expected balance; a failed ledger insert rolled back its wallet update |

The write integration also covered registration, sessions, profile updates, Admin RBAC, product creation, wishlist/like/review/follow/report/moderation, submission approval and ownership, DC idempotency, insufficient balance and logout. Two QA runs created 8 QA users and 4 QA products. They remain for audit; all QA users are suspended, their sessions revoked, and their products archived. The QA Admin privilege was removed. No imported user or product was modified by the QA script.

## Dependencies and scope

Prisma remained at 7.10.1. Only `@prisma/adapter-pg` and `pg` were added for PostgreSQL. Measured `node_modules` directory contents: root **97,710,208 bytes**, server **406,592,081 bytes**, combined **504,302,289 bytes (0.470 GiB)**, below the 2 GiB limit. No local PostgreSQL Server, psql, Docker, Supabase Auth or SDK was installed.

## Warnings and next steps

1. The `pg` driver emits a deprecation warning about overlapping `client.query()` use. A trace points to `@prisma/adapter-pg`'s `PgTransaction.performIO`, called by Prisma Client. All tested operations passed. Check compatibility before a future `pg` 9 upgrade; no package upgrade was done now.
2. A full PostgreSQL restore rehearsal requires a separate empty Supabase project. The original SQLite snapshot, export, import guard and exact cutover verification passed, but a remote restore was not run against a second project.
3. This is a localhost integration result, not a Production readiness certification. Frontend integration and browser testing were outside this migration scope.
4. Exact snapshot comparison (`db:verify`) was performed before QA writes. Future data changes make its row counts intentionally differ; use `db:audit` for the live database.

See [quick guide](SUPABASE_MIGRATION.md) for opening the Backend, checking the connection and safe backup/restore steps.
