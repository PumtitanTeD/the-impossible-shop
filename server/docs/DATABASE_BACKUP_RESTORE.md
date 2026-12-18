# SQLite backup and restore procedure

## Backup taken for this step

Before database preparation, `better-sqlite3`'s online backup API created a transactionally consistent snapshot at `server/backups/2026-10-18-postgresql-preparation/dev.db`. It was **not** made by copying a potentially changing database file. Source and backup both passed `PRAGMA integrity_check = ok`; backup `foreign_key_check` returned 0. Key counts matched: User 6, Product 20, Wallet 6, WalletTransaction 8, OwnershipEvent 20, Session 3, AdminAuditLog 2. Backup size: **421,888 bytes**. SHA-256: `d6ed891511b69d7c1ad2b01e46df2c9a09a2ee5a98e6ca1674667f17fa3b7036`.

## Tested restore to a new path

The following command was run from `server/`; it produced `restore-rehearsal.db` **without replacing `prisma/dev.db`**:

```powershell
node scripts/restore-sqlite-copy.mjs backups/2026-10-18-postgresql-preparation/dev.db backups/2026-10-18-postgresql-preparation/restore-rehearsal.db
node scripts/audit-database.mjs backups/2026-10-18-postgresql-preparation/restore-rehearsal.db
```

Restored DB: 421,888 bytes, integrity `ok`, foreign-key violations 0, all key counts equal and all economy/ownership/audit mismatches 0. The restore script refuses to overwrite any existing file and restricts source/destination to the ignored `backups/` tree.

For a future operational restore, first stop the Backend and preserve the current DB separately. Restore a validated backup to a **new** path, audit it, point a test process at that path, then arrange a deliberate switchover only after review. Never run a file-copy command over `prisma/dev.db` while the app is live. This step did not perform any live switchover.

`server/.gitignore` excludes `backups/`, `*.db`, `.env`, generated client and `node_modules/`. The transfer export also contains password and session hashes; do not commit, share, or print it. Windows filesystem ACLs should restrict access to the local operator. In a later real migration, use encrypted backup storage and an approved retention/deletion policy.
