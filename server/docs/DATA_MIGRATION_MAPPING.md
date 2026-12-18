# SQLite to PostgreSQL data mapping

All **22 Prisma models** and relations have the same fields in the preparation schema. `check-schema-parity.mjs` checks this offline. The PostgreSQL schema changes only provider, generated-client output, and DateTime native storage (`TIMESTAMPTZ(3)`). The SQLite `_prisma_migrations` table is **not** transferred; PostgreSQL tracks its own two migrations.

| SQLite value | PostgreSQL destination / transformation | Validation |
|---|---|---|
| `String` IDs, including `nova`, `OVL-001`, UUID strings | `TEXT`, byte-for-byte values | No UUID cast or re-keying; FK and unique checks |
| `DateTime` with explicit offset | `TIMESTAMPTZ(3)`, converted to UTC ISO 8601 | Reject missing/invalid timezone |
| `Int` DC balance, delta, price, rating | `INTEGER` (signed 32-bit) | Reject out-of-range values; check nonnegative Wallet and positive prices |
| SQLite Boolean 0/1 | PostgreSQL `BOOLEAN` | Only 0/1 accepted |
| Text, descriptions, JSON-encoded audit details | `TEXT`, SQL single quotes escaped | Reject NUL; preserve content |
| Nullable values | SQL `NULL` | Exact table/column inventory required |

Import order follows foreign keys:

1. `User`
2. `UserCredential`, `UserProfile`, `UserPreference`, `Session`, `PasswordResetToken`, `EmailVerificationToken`, `SecurityAuditLog`
3. `Market`, then `Product`
4. `Wallet`, then `Listing`, `Purchase`, `OwnershipEvent`, `WalletTransaction`
5. `Submission`, `Wishlist`, `Like`, `Review`, `Follow`, `Report`, `AdminAuditLog`

The actual transfer manifest records counts for **every** table. The current snapshot has 6 users, 2 credentials, 3 sessions, 20 products, 6 Wallets, 8 ledger entries, 20 ownership events, 16 Listings, 4 Reviews and 2 Admin audit entries; 100 total rows across all 22 tables. Other empty tables remain in the schema and are checked as zero. A separate synthetic fixture covers nonempty Purchase and Admin adjustment paths.

Password hashes, session token hashes and CSRF hashes are transferred **unchanged**, never printed. Their export JSON and SQL are sensitive even though raw passwords/tokens are absent. Export and SQL live only in ignored `server/backups/`; restrict filesystem access, do not attach them to issues, and dispose of them deliberately after a later approved migration. No credentials or full data rows appear in routine script output.
