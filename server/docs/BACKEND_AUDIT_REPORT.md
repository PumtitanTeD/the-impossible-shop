# OVL111 Backend security audit — 2026-10-18

## Scope and result

**PASS WITH WARNINGS** for localhost Frontend integration. This is not a production security approval. Audited the Fastify/Prisma/SQLite Backend, authentication, marketplace, Dream Coin accounting, migrations, and dependencies. No Frontend files or real user data were changed. The development database was backed up before code changes to `server/backups/2026-10-18-security-audit/dev.db` (421,888 bytes); source and backup passed SQLite integrity checks.

## Findings

| Severity | Finding | Action / remaining risk |
|---|---|---|
| Critical (development tools) | Backend Vitest tree had two critical advisories (`vitest`, `tinypool`) and one moderate (`@vitest/mocker`) in `npm audit`. | Updated only Backend Vitest to 4.1.11. Backend `npm audit` now reports **0** vulnerabilities. The separate root Frontend tree still reports two critical and one moderate development-tool findings; its files were out of scope. Do not run the root test UI on an untrusted network. |
| Medium | Public `/demo-users` returned registered accounts, including an Admin ID, name and role. | Filtered to `kind=DEMO`; regression test verifies registered IDs are absent. |
| Medium | Legacy `/creators/:id/follow` could follow a private or inactive registered account while the v1 route denied it. | Applied the same active/public rule and tested private-account denial. |
| Medium | Purchase checked JavaScript safe integer overflow, not Prisma `Int`'s 2,147,483,647 limit. | Rejects seller overflow with `409 BALANCE_LIMIT` before writes; unit and integration rollback tests pass. |
| Medium | A pending idea could be approved after its submitter became suspended or deleted, creating an unusable ownership record. | Approval now requires an active registered submitter; regression test confirms the submission remains pending on denial. |
| Low | Unbounded page number could create extreme SQL offsets; API responses lacked explicit cache and browser hardening headers. | Page capped at 100,000; added `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, and `X-Frame-Options: DENY`. |
| Warning | Local terminal mail prints reset/verification links. | Intended only for developer localhost; terminal access exposes tokens. Replace before any non-local use. |
| Warning | Per-process login/global rate limiting and SQLite single-writer design are not multi-instance abuse controls. | Keep single-process localhost deployment. Dedicated distributed controls and production security review remain required. |
| Warning | The separate Frontend Vite origin cannot use credentialed browser requests yet because the API rejects cross-origin requests. | Decide a narrow local origin/CSRF/CORS contract during Frontend integration. |

No SQL string interpolation was found in request-driven database queries. Request filters are Zod-validated and Prisma parameterized. The tests cover role spoofing, IDOR, CSRF, account status, session revocation, double purchase, wallet adjustment idempotency and rollback; see `API_TEST_REPORT.md`.

## Evidence and limits

- Backend tests: **35 passed, 0 failed** across 4 files. Backend typecheck and build passed. `npm audit` in `server/`: **0** findings. Root dependency audit: **3** development-tool findings (2 critical, 1 moderate), left untouched by the Backend-only constraint.
- SQLite development DB: integrity `ok`, foreign-key violations 0, 4/4 migrations applied, 70 indexes, 2 immutable-ledger triggers, 0 wallet/owner/listing mismatch. `DATABASE_INTEGRITY_REPORT.md` has counts and commands.
- Local HTTP smoke test on ephemeral `127.0.0.1` port: `/health` 200, `/products?limit=1` 200 and total 20.
- Synthetic dataset benchmark: 100 users, 1,000 products, 10,000 ledger rows. Concurrent purchase returned one 201 and one 409; all post-run integrity checks were zero. See `API_TEST_REPORT.md`.
- Combined `node_modules` measured **503,743,979 bytes (0.469 GiB)**, below the 2 GiB limit.
- No external provider, internet-facing, browser cross-origin, multi-process, sustained load or disaster recovery to disk was tested. Backup content was restored to an in-memory SQLite database and validated; a production recovery exercise remains open.

## Compatibility

Existing response envelope and ordinary route payloads are unchanged. `/demo-users` now lists Demo accounts only; page values above 100,000 now return validation error; approval of an inactive submitter now returns 409. Added response headers. No migration was added.

Security reference: [OWASP CSRF Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html), [Vitest advisory GHSA-82fw-gwwq-j7x9](https://github.com/advisories/GHSA-82fw-gwwq-j7x9), [Tinypool advisory GHSA-85c8-ppgw-ccpr](https://github.com/advisories/GHSA-85c8-ppgw-ccpr).
