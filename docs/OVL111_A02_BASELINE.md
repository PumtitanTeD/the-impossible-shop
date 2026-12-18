# OVL111 A02 — Project Baseline & Safety

This is the Round 2 baseline for **The Impossible Shop**. Current executable source and configuration take priority over historical reports.

Status labels:

- **CONFIRMED** — present in current source or configuration.
- **DOCUMENTED** — stated by an existing project document but not re-verified here.
- **UNKNOWN** — not established by current repository evidence.

## Current stack

- **CONFIRMED:** React, Vite, TypeScript, React Router and Zustand frontend (`package.json`, `src/main.tsx`, `src/store/useShop.ts`).
- **CONFIRMED:** Fastify, Node.js, TypeScript, Prisma and PostgreSQL backend (`server/package.json`, `server/src/main.ts`, `server/src/db.ts`).
- **CONFIRMED:** Supabase supplies PostgreSQL only. Authentication and sessions remain in Fastify/Prisma; the browser does not connect directly to Supabase.
- **CONFIRMED:** Normal Backend tests use temporary SQLite databases. Legacy SQLite files and migrations remain for recovery and isolated regression tests.

## MVP capabilities and current rules

| Area | Status | Current evidence-based baseline |
| --- | --- | --- |
| Four Markets and catalog | CONFIRMED | Fantasy, Historical, Space and Future are served by Backend APIs. The seed catalog contains 20 unique Product IDs. Search, filters, sorting and active listing data come from the Backend. |
| Product detail | CONFIRMED | Displays Backend product, owner, creator, listing, reviews and ownership history. Bilingual Lore is a frontend content layer matched only by Product ID. Dream Coin and abilities are identified as fictional. |
| Account and Profile | CONFIRMED | Registration, login, logout, session management and profile updates use HttpOnly cookie sessions and Backend authorization. |
| Collection and Wishlist | CONFIRMED | Collection is derived from Backend ownership. Wishlist is stored separately through authenticated APIs. |
| Dream Coin Wallet | CONFIRMED | Balance and append-only ledger data come from the Backend. Purchase and Admin adjustment paths validate integer bounds and prevent negative balances. |
| Trading and ownership | CONFIRMED | Only an active registered owner can list or cancel a listing. Purchase runs in a server transaction, claims the listing once, moves DC, records ledger entries and transfers the single `ownerId`. |
| Submission and moderation | CONFIRMED | Users submit text ideas. Admin approval or rejection is required; approval creates an unlisted product owned by the submitter. Artwork upload is not implemented. |
| Community | CONFIRMED | Public creator discovery, follow/unfollow, artifact reviews and a product-like leaderboard use Backend APIs. Discovery covers people referenced by current products, not a full public directory. |
| Deployment | CONFIRMED | The API is localhost-only and refuses `NODE_ENV=production`. No production or staging deployment configuration is present. |

## Known limitations

- **CONFIRMED:** No artwork-upload API, user-to-user DC transfer, pending ledger state, community activity feed, complete public-user directory or user leaderboard.
- **CONFIRMED:** Community discovery performs multiple per-profile/per-product requests and is not designed for a large catalog.
- **CONFIRMED:** The seed script contains demo users, wallets and example reviews. Their desired launch visibility is not defined here.
- **DOCUMENTED:** Previous Supabase integration checks left suspended QA accounts and archived QA products for audit.
- **UNKNOWN:** Current live row counts, migration state, RLS state, backups and Supabase project classification were not queried during A02.

## Database environment baseline

- **CONFIRMED:** `server/.env` selects one remote Supabase PostgreSQL target, labelled **DB-A** in audits without revealing its identifier.
- **CONFIRMED:** Local runtime reads `DATABASE_URL`. Prisma migrations select `DIRECT_URL`, falling back to `DATABASE_URL`; `DIRECT_URL` is currently absent, so both select DB-A.
- **CONFIRMED:** DB-A is used by local development and manually invoked Supabase QA/integration tools. Normal Vitest tests remain on temporary SQLite files.
- **CONFIRMED:** `.env.production`, `.env.staging` and `.env.test` are absent. Application startup is not production-capable.
- **UNKNOWN:** Supabase Dashboard classification, branching, backup policy and use by systems outside this workspace require manual Dashboard verification.

## Database write protection

Persistent database commands require three matching values in the current terminal:

1. `OVL_DB_ENVIRONMENT` — `development`, `test` or `staging`; Production is rejected.
2. `OVL_DB_WRITE_ACTION` — the exact action being run.
3. `OVL_DB_TARGET_FINGERPRINT` — the redacted fingerprint produced by the offline inspector.

Inspect the runtime target without connecting:

```powershell
cd server
npm run db:guard:inspect
```

For migrations, use `npm run db:guard:inspect:migration`. Compare the fingerprint with the approved environment record, set the three variables only in the current terminal, run one intended command, then remove the variables.

Protected actions are PostgreSQL migration, local SQLite migration, remote and local import, seed, Admin bootstrap, real Supabase write integration, proxy write integration and Zustand-store write integration. Existing `--write-qa-data` acknowledgement remains required by live integration scripts.

Directly invoking `prisma migrate deploy`, using an unguarded external SQL client, editing a script, or calling the application APIs with authorized credentials can bypass this application-level guard. Those actions require separate operator controls and Supabase access policy.

## Unresolved owner decisions

- **UNKNOWN:** Long-term Dream Coin issuance, replenishment and administrative award policy beyond implemented mechanics.
- **UNKNOWN:** Whether demo users/reviews should remain visible at launch.
- **UNKNOWN:** Whether archived products should remain directly readable by ID.
- **UNKNOWN:** Moderation standards, response time, appeal process and retention policy.
- **UNKNOWN:** Whether DB-A should remain Development and which separate project or branch will serve Staging and Production.
