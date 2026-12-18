# Phase 5 capability audit

Checked against `server/src/app.ts`, `server/src/routes/users.ts`, `server/src/services/economy.ts`, the existing frontend store and API client, and the four supplied Phase 5 images. The mockup people, balances, transactions, ratings, and artifacts are visual references only.

| Feature | Existing source | Phase 5 behavior |
| --- | --- | --- |
| Dream Coin balance | `GET /api/v1/users/me/wallet` | Authenticated Backend balance |
| Wallet ledger | `GET /api/v1/users/me/transactions` | Real ledger entries, local type/time filters; persisted entries labeled Recorded |
| Pending wallet status | No status field on ledger entries | Deferred; no pending status invented |
| DC send/receive | No user transfer API | Deferred; no transfer controls |
| Marketplace | `GET /products` includes active listing and owner | Real catalog listings, client filters |
| My listings | Product ownership and listing from `GET /products`; `GET /api/v1/users/me/collection` also exists | Current owned products only |
| List/edit/cancel | `POST/DELETE /api/v1/products/:id/listing` | Server validates owner, price, account, and listing state |
| Purchase | `POST /api/v1/products/:id/purchase` | Confirmation before request; server transaction validates balance, ownership and stale listing |
| Trading history | `GET /me/purchases` | Completed buys and sales only |
| Submission | `POST /submissions`, `GET /me/submissions` | Four-step text wizard and real pending/approved/rejected status |
| Artwork upload | No submission upload API | Deferred; explicit unavailable state |
| Approval | Admin submission review endpoints | Existing Admin process only; frontend does not publish |
| Public discovery | `GET /creators/:id`, IDs from real products | Anonymous request enforces public profile visibility; discover owners and creators of active artifacts |
| Follow/unfollow | `PUT/DELETE /creators/:id/follow`, `GET /me/following` | Authenticated server action |
| Reviews | `GET /products/:id/reviews`, `PUT /products/:id/review` | Read and write against active artifacts with authenticated API |
| Rankings | `GET /rankings?limit=20` | Backend likes ranking of artifacts |
| Full directory/activity feed | No suitable public endpoints | Deferred |

No Backend source, Prisma schema/migration, Supabase data, economy rule, original 20 products, Lore, or artwork was changed. No deployment or dependency installation was performed. `00_Phase5_Overview.png` and a Phase 5 README were not present when implementation began; the four attached images were copied here unchanged.

## Verification boundary

Frontend TypeScript, build, and existing tests passed. Backend TypeScript and existing tests passed. Read-only local Backend requests returned 20 products, 16 active listings, 20 ranking rows, and a 401 response for an unauthenticated wallet request. Signed-in visual flows and rendered Desktop/Tablet/Mobile screenshots were not verified because the computer-use browser inventory was empty and the headless browser launch was blocked by the execution policy. Existing Backend tests cover ownership, insufficient balance, double purchases, concurrent buyers, rollback, Admin submission approval, follows and reviews; these are isolated tests, not a live signed-in browser run.
