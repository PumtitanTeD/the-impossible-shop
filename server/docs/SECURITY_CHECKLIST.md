# Local security checklist

| Control | Local implementation / verification |
|---|---|
| Passwords | Argon2id hash, no plaintext column; automated register/login tests |
| Sessions | 32-byte random cookie, SHA-256 hash in SQLite, expiry and revocation tests |
| Cookies | HttpOnly, SameSite=Strict, Path=/; Secure when HTTPS |
| CSRF | Session-bound token hash, required on unsafe authenticated requests; origin/fetch-site checks |
| Authorization | User ID and role resolved from session; private queries scoped to that ID |
| Admin bootstrap | Interactive local CLI; no embedded password; Demo admin cannot authenticate |
| Input | Zod strict body validation and 16 KiB body limit |
| Abuse | 120/minute global limiter and 5 failed login attempts per identifier/IP for 15 minutes |
| Errors and logs | Consistent error envelope; no password/session/reset token in responses or audit logs |
| Data integrity | Database transaction for wallet/ownership; rollback and concurrent purchase tests |
| Admin DC changes | Session-derived ADMIN role, CSRF, required reason and idempotency key; wallet/ledger/audit in one transaction, append-only ledger triggers, concurrent and rollback tests |
| Network | Bind 127.0.0.1, reject remote source IP, no CORS |
| Disclosure | `/demo-users` lists Demo accounts only; registered IDs/roles excluded in regression test |
| Legacy access | `/creators/:id/follow` checks account active and public visibility, matching v1 follow |
| IDOR | Own profile, wallet, ledger and sessions derive user ID from session; cross-user session revocation returns 404 |
| Wallet limit | Sale credit rejects balance above Prisma Int maximum (2,147,483,647) before transaction writes |
| Approval | Submitted product cannot be approved into a suspended/deleted account's collection |
| Pagination | Page 1–100,000 and limit 1–100 validated before SQL offset calculation |
| Response headers | No-store, nosniff, no-referrer and deny framing; localhost smoke confirms no-store |
| Dependencies | Backend `npm audit` 0 after Vitest 4.1.11 update; root Frontend test tree still has 3 findings outside this Backend-only scope |
| Database audit | Read-only `node scripts/audit-database.mjs`; 0 FK, balance, owner, listing, purchase and Admin audit mismatches on development DB |

This local API is intentionally not publicly deployable. `NODE_ENV=production` refuses startup until HTTPS, real email delivery, abuse controls across processes, operational secret handling and a dedicated security review are implemented. The Terminal Mail Adapter prints reset/verification links only on the developer's machine.

Audited 2026-10-18: Backend 35/35 tests, build/typecheck pass. Remaining: browser-origin integration, root dev dependency findings, long-running/multi-process abuse tests and full disk recovery exercise. See `BACKEND_AUDIT_REPORT.md`.
