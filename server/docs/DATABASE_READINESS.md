# Database readiness — 2026-10-18

> Historical readiness report from the SQLite preparation phase. Current Supabase status is in [SUPABASE_MIGRATION.md](SUPABASE_MIGRATION.md).

**PASS WITH WARNINGS** for PostgreSQL migration *preparation*. SQLite and the existing Backend API remain active. This is **not** a claim that PostgreSQL migration has passed.

Passed: consistent online SQLite snapshot; verified disk restore to a new file; current SQLite integrity/foreign keys/economy/ownership checks; 4/4 SQLite migrations current; separate 22-model PostgreSQL schema valid in Prisma 7.10.1; separate PostgreSQL baseline SQL generated offline; custom database checks/immutable-ledger migration prepared; export + transform of all 22 current tables and 100 rows; offline SQLite replay with exact normalized content and zero integrity mismatches; synthetic purchase + Admin DC adjustment transfer rehearsal. Backend regression: **35 passed, 0 failed**; transfer-model tests: **5 passed, 0 failed**; Backend typecheck and build passed. Measured `node_modules`: root **97,710,208 bytes**, Backend **406,033,774 bytes**, combined **503,743,982 bytes (0.469 GiB)**, below 2 GiB. No package or Prisma upgrade was performed.

Warnings/gates for next phase:

- PostgreSQL server and `psql` are absent on this machine. **PostgreSQL migration deployment, import, verification, runtime adapter and PostgreSQL-backed Backend integration tests were not run.**
- `@prisma/adapter-pg` and `pg` are not installed; no dependencies were added for this preparation. Install only when a PostgreSQL runtime is actually authorized.
- The current SQLite snapshot has no Purchase rows. Synthetic replay covers a Purchase, but a later representative production-sized rehearsal is still needed.
- Same-timestamp WalletTransaction or OwnershipEvent ties would block export until chronological ordering is made explicit. Current snapshot has zero such ties.
- Active sessions and hashes are retained in transfer data. Decide deliberate cutover/session policy, and protect export files as sensitive data.
- Test future PostgreSQL transaction isolation, concurrent purchases, Admin idempotency, trigger behavior, and rollback on the actual local PostgreSQL server. No Frontend integration or deployment belongs to this step.
