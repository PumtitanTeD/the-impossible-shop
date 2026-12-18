# API and performance test report — 2026-10-18

## Automated regression

Run from `server/`: `npm test -- --reporter=dot`, `npm run typecheck`, `npm run build`, `npm audit`.

| Gate | Actual result |
|---|---|
| Backend Vitest | 4 files, **35 passed, 0 failed** |
| TypeScript typecheck | pass |
| Build | pass |
| Backend dependency audit | 0 vulnerabilities |
| Real localhost HTTP smoke | `/health` 200; `/products?limit=1` 200; total 20 |

The tests migrate and seed **temporary databases**. Coverage includes registration and login, Argon2id hashes, sessions/expiry/revocation, CSRF, origin checks, private profiles/IDOR, Admin/Moderator/User RBAC, market/product management, filters and validation, collections/wishlists, likes/reviews/follows, submissions/approval, listings/purchases, concurrent buyers, ledger and audit rollback, Admin DC credit/debit/idempotency/concurrency, reports, rate limits and non-local IP rejection. New cases cover registered account disclosure in `/demo-users`, private follows through the legacy route, wallet overflow, inactive-submitter approval denial, account/session spoofing and excessive page numbers. Happy, error, unauthorized and edge paths are represented. This is not a claim of exhaustive route-by-route or browser E2E coverage.

## Isolated synthetic benchmark

Run `npm run build` then `node scripts/performance-audit.mjs` from `server/`. The script creates a fresh OS temporary SQLite DB, applies migrations, loads 100 users, 1,000 products and 10,000 ledger rows, runs Fastify injection requests, validates integrity, and removes its temporary DB. It does not use `prisma/dev.db`.

Last run on this machine:

| Operation | Samples | Median | p95 | Maximum |
|---|---:|---:|---:|---:|
| `/products?page=10&limit=20` | 25 | 8.13 ms | 25.05 ms | 245.96 ms |
| `/products?q=Artifact%209&limit=20` | 25 | 5.94 ms | 12.20 ms | 18.95 ms |
| `/api/v1/users/me/transactions?page=3&limit=20` | 25 | 3.12 ms | 4.57 ms | 8.67 ms |

16 concurrent product page reads completed in 183.49 ms wall time. Two concurrent buyers for one listing returned `[201, 409]`; exactly one sale committed. Post-run foreign-key, wallet-ledger, ownership-history and purchase-ledger mismatch counts were all zero. Process RSS rose from 93,626,368 to 175,652,864 bytes (delta 82,026,496) during seeding and requests. Cold first-request/VM work affects the 245.96 ms maximum. These are single-process local measurements, not throughput guarantees or sustained-load results.

Remaining test work: browser credentialed integration after origin policy is chosen; multi-process/distributed abuse testing if deployment scope changes; long-running load and disk-restore rehearsal before production use. Root Frontend tests were not run or modified in this Backend-only audit.
