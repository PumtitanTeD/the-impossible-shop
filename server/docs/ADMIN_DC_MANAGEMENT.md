# Admin Dream Coin management

> This records the original SQLite implementation and tests. Current Supabase setup is in [SUPABASE_MIGRATION.md](SUPABASE_MIGRATION.md); the Admin API contract is unchanged.

Dream Coin (DC) is fictional credit with no real-world monetary value. This local Backend has no purchase, exchange, withdrawal or cash-out path. Only an authenticated, ACTIVE, REGISTERED `ADMIN` can adjust the wallet of an ACTIVE, REGISTERED user. Historical credentialless Demo users can be inspected but cannot receive new adjustments.

## Ledger and integrity

Four adjustment types are supported: `ADMIN_REWARD`, `ADMIN_COMPENSATION`, `ADMIN_CREDIT_ADJUSTMENT` and `ADMIN_DEBIT_ADJUSTMENT`. `amount` is always a positive integer. The type determines whether the server credits or debits the wallet. The client cannot supply the current balance, resulting balance, admin ID or role.

Each successful request updates the wallet, inserts one WalletTransaction and inserts one AdminAuditLog inside one SQLite transaction. The ledger records transaction ID, target User ID, Admin actor ID, type, signed delta, amount derivable from the delta, balance before and after, reason, optional reference ID and timestamp. Failed audit or ledger insertion rolls back the balance. SQLite constraints reject malformed adjustment rows and triggers reject updates or deletes of any WalletTransaction row. Correct a past entry by posting a new adjustment with its transaction ID as `referenceId`.

Every POST requires a fresh `Idempotency-Key` (16–128 ASCII letters, digits, `.`, `_`, `:`, `-`; first character alphanumeric). The database stores its SHA-256 hash under a unique index. Replaying the same key with the same Admin, target and normalized body returns the original transaction with `replayed: true` and no extra credit or audit row. Reusing a key with different details returns `409 IDEMPOTENCY_CONFLICT`. The key is global to this local database.

The service checks the account states and balance inside the transaction, uses a compare-and-update wallet write and retries transient SQLite write conflicts. A debit cannot make the wallet negative; a credit cannot exceed the supported integer wallet limit of 2,147,483,647 DC. Existing purchase and ownership transactions remain separate and use the same wallet row, so concurrent changes cannot silently overwrite a balance.

## Migration and local operation

Before migration, `server/prisma/dev.db` was backed up with SQLite's online backup API to `server/backups/2026-10-18-admin-dc/dev.db`. At backup time both databases passed `PRAGMA integrity_check = ok`, with 5 Users, 20 Products, 20 OwnershipEvents, 5 Wallets and 5 WalletTransactions. Migration `20261017171206_admin_dc_management` preserved these counts and passed `PRAGMA foreign_key_check` after deployment. Retain the backup locally; it is ignored by Git.

From `server/`, run `npm run db:migrate`, `npm run db:generate`, then `npm run dev`. If this is the first Admin account, run `npm run admin:bootstrap` in a local interactive Terminal. Existing Demo `admin` has no credentials. No Frontend files or cloud services are involved.

See [API_ADMIN_WALLET.md](API_ADMIN_WALLET.md) for endpoints and PowerShell requests. Automated tests use separate temporary SQLite databases; run `npm test`, `npm run typecheck` and `npm run build` from `server/`.
