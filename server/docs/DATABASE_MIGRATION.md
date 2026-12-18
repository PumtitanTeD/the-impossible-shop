# Database migration to v2

The pre-migration database was backed up using SQLite's online backup API to `server/backups/2026-10-17-auth-v2/dev.db` before applying `20261017144237_auth_users_v2`. Both source and backup passed `PRAGMA integrity_check = ok` with 4 Users, 20 Products and 0 Purchases at backup time. The backup folder is ignored by Git and should be retained locally.

The migration adds account status/kind to User and creates UserCredential, UserProfile, UserPreference, Session, PasswordResetToken, EmailVerificationToken and SecurityAuditLog. It preserves existing User IDs and foreign keys, ownership and wallet history. The four seeded IDs `nova`, `lumi`, `orion`, `admin` are marked `DEMO` and receive no credentials. New registrations get fresh UUIDs, so there is no automatic mapping of old items to new accounts.

For a future database with live local changes: stop the Backend, make a SQLite backup (including WAL/SHM if using a file copy), run `npm run db:migrate`, then `npm run db:generate` and `npm run db:seed`. Never run `prisma migrate reset` against valued data. The migration SQL is reviewable in `prisma/migrations/20261017144237_auth_users_v2/migration.sql`.

After migration verify `PRAGMA integrity_check`, compare Product/Purchase/OwnershipEvent counts, and confirm seeded Demo Users retain their wallets. The automated tests apply all migrations to separate temporary SQLite files. PostgreSQL conversion will need a new adapter and migrations; transaction business rules can remain in the service layer.

The subsequent Admin DC migration `20261017171206_admin_dc_management` has its own pre-migration online backup at `server/backups/2026-10-18-admin-dc/dev.db`. It extends WalletTransaction with nullable admin metadata, retains legacy rows, adds a unique hashed idempotency key, conditional adjustment constraints and append-only update/delete triggers. Before and after migration, counts remained 5 Users, 20 Products, 20 OwnershipEvents, 5 Wallets and 5 WalletTransactions; `PRAGMA integrity_check` and `PRAGMA foreign_key_check` passed.

For the separate PostgreSQL preparation performed on 2026-10-18, see [POSTGRESQL_MIGRATION_PLAN.md](POSTGRESQL_MIGRATION_PLAN.md). No PostgreSQL migration was applied to this SQLite database.
