# OVL111 database audit — 2026-10-18

> Historical SQLite audit. Current Supabase setup is in [SUPABASE_MIGRATION.md](SUPABASE_MIGRATION.md).

## Scope and current state

The live Backend still uses **Prisma 7.10.1 + SQLite** through `prisma/schema.prisma`, `prisma.config.ts`, and `src/db.ts`. No provider, API contract, dependency or live database migration was changed in this step. The checkout is not a Git repository; source and transfer artifacts were inspected directly.

The Prisma schema contains **22 models**. Development SQLite has **4 applied migrations**, all current (`prisma migrate status`), **70 SQLite indexes including automatic indexes**, primary/foreign keys and unique indexes, and two append-only `WalletTransaction` triggers. Key uniqueness includes credentials (`username`, `email`), session/token hashes, one Listing per Product, Review per user/product, Wishlist/Like/Follow composite keys, OwnershipEvent per Purchase, and Admin DC idempotency key hash.

The migration SQL also has checks not fully expressed in Prisma schema: positive listing/purchase prices, nonnegative Wallet/ledger balances, rating 1–5, and required Admin adjustment metadata and arithmetic. These have explicit counterparts in the *separate* PostgreSQL integrity migration. Product has a single non-null `ownerId`; OwnershipEvent history is checked for a valid chain and latest owner.

## Snapshot audit

Read-only audit of the new consistent SQLite snapshot and current development DB:

| Item | Result |
|---|---:|
| SQLite integrity / foreign key violations | `ok` / 0 |
| Users / Products / Wallets | 6 / 20 / 6 |
| Wallet ledger / Ownership events | 8 / 20 |
| Sessions / Admin audit entries | 3 / 2 |
| Negative or over-limit Wallets | 0 |
| Wallet balance vs sum of ledger | 0 mismatches |
| Wallet ledger running-balance sequence | 0 mismatches |
| Product owner vs latest history | 0 mismatches |
| Ownership history chain | 0 mismatches |
| Active Listing owner/status | 0 mismatches |
| Purchase ledger/event linkage | 0 mismatches (no current purchases) |
| Admin DC adjustment vs audit log | 0 mismatches |
| Duplicate Admin idempotency hashes | 0 |

The real snapshot has **zero purchases**. A separate synthetic SQLite fixture with a purchase and an Admin DC adjustment passed export, transformation and replay. The normal Backend regression suite covers concurrent purchases, adjustments and rollback. No data anomaly required a live database repair.

## Migration risks to address later

- Prisma `String` IDs mix demo names (`nova`), catalog IDs (`OVL-001`) and generated UUID strings. Keep PostgreSQL IDs as `TEXT`; do not cast all IDs to native UUID.
- SQLite DateTime values are timezone-bearing text. The preparation schema uses PostgreSQL `TIMESTAMPTZ(3)`; transform requires an explicit offset and writes UTC ISO timestamps.
- Dream Coins remain **32-bit signed integers** in both schemas with nonnegative Wallet checks. No decimal/floating-point or real-money conversion is introduced.
- SQLite's `rowid` supplies a tie-breaker for history ordering. The exporter refuses snapshots with same-timestamp events for one product or wallet, because PostgreSQL cannot reproduce an ambiguous order from the current model. This snapshot has zero such ties.
- Runtime PostgreSQL use will require a matching Prisma `@prisma/adapter-pg` driver setup and PostgreSQL regression tests in a later authorized phase. Nothing was installed or switched now.
