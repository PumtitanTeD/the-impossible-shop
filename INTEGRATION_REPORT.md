# OVL111 Frontend ↔ Backend integration

Date: 18 October 2026 (Asia/Bangkok)  
Status: **PASS WITH WARNINGS** for localhost development

## Connected systems

| Area | Source of truth and behavior |
| --- | --- |
| Account | Register, login, logout, session refresh and profile use `/api/v1/auth/*` and `/api/v1/users/me`. Browser-managed HttpOnly cookies; no password/session storage in LocalStorage. |
| API transport | One typed `api()` client uses same-origin `/backend` Vite proxy, `credentials: same-origin`, CSRF for mutations, error messages, 401 handling and serialized mutations so concurrent writes do not invalidate one another's CSRF token. |
| Markets | Markets, products, details, ranking and server-side search/filter/sort come from Fastify. Product detail loads reviews; creator profile loads from the Backend. |
| Social | Wishlist, likes, reviews, creator follow/unfollow and reports use authenticated APIs and refresh server state. |
| Ownership and DC | Collection, wallet ledger, listings, price changes and purchases use Backend APIs. The Browser never writes a balance or owner ID. Successful writes refresh catalog, wallet, collection and relevant Admin data. |
| Submissions | Submit and own status use Backend; Admin approve/reject creates an unlisted database product owned by its creator. |
| Admin | Backend role checks protect overview, user role/status, product creation/edit/archive/listing removal, submissions, reports, purchases, DC adjustments and Admin audit history. DC adjustment retries reuse the same Idempotency-Key for identical form input. |

The existing CSS, theme, layout and animations were not edited. Login/Register and Profile use existing form classes. Historical Demo LocalStorage data remains untouched but is no longer read for runtime balances, products or ownership. Demo user switching was removed from account mode. No dependency was installed for this step.

## API contract additions

- `GET /me/likes` returns the current user's liked product IDs so the existing heart state can be restored after refresh.
- `GET /creators/:id` returns a public creator summary by the ID already used by the UI. Private registered profiles remain inaccessible to other users.
- `DELETE /admin/products/:id/listing` removes an active listing with an Admin role check and Admin audit entry.
- Existing `POST /products/:id/listing` now lets its verified current owner update an active listing price; a concurrent purchase still checks listing state and price.

Existing endpoint responses and authentication rules remain unchanged. The new routes are listed in Backend OpenAPI.

## Bugs found and fixed

- The old Frontend updated DC and ownership in LocalStorage. Runtime actions now call Backend mutations and re-read authoritative wallet, listing and owner state.
- The first Vite command forced `127.0.0.1:5173`, while Backend `APP_ORIGIN` is `http://localhost:5173`. The script now uses the configured `localhost` host, preserving the Backend origin check.
- The first integration rehearsal hit the Backend's 120-request/minute rate limit because every small action reloaded the entire catalog, private account and Admin dashboard. Actions now refresh only the affected data; the test harness waits for a new rate-limit window when switching accounts rapidly.
- Root `npm test` initially collected a Backend Node test file that Vitest cannot run. A root Vitest config now scopes the Frontend suite to `src/`; Backend tests remain in `server/`.
- A user browser screenshot exposed a blank Home page with React's `getSnapshot` / maximum update depth error in `ProductCard`. Its Zustand selector returned a fresh empty array on every snapshot for signed-out visitors. The card now selects stable store data and derives the optional Wishlist outside the selector. Frontend build and 10 tests passed again after this fix; a fresh browser render still needs user confirmation.

## Test evidence

| Check | Result |
| --- | --- |
| Frontend TypeScript (`npm run typecheck`) and Vite build | PASS in final run |
| Frontend Vitest | **10 passed, 0 failed** (domain and API client CSRF tests) |
| Backend TypeScript and build | PASS in final run |
| Backend Vitest | **37 passed, 0 failed** in final run (isolated SQLite; includes creator privacy, owner price update and Admin listing audit tests) |
| Real Supabase Backend write integration from database cutover | **49 checks passed** (purchase concurrency, Admin DC concurrency/idempotency, rollback and account flows) |
| Real HTTP through Vite proxy → Fastify → Supabase | **23 checks passed**: register, Cookie/session, profile, wallet, Wishlist, Like, Review, Submission, USER Admin denial, CSRF denial, logout and login |
| Real Zustand store through API client → Vite proxy → Supabase | **41 checks passed**: hydration/refresh, registration, Wishlist/Like/Follow, submission, Admin approval, listing, purchase, balanced buyer/seller wallets, ledger, Admin DC adjustment/audit, USER denial and login persistence. The script respected the unchanged Backend rate limit. |
| Supabase integrity after proxy test | PASS: 22 tables, all 12 mismatch categories at zero |
| Local HTTP reachability | Frontend `http://localhost:5173/` **200**; Backend `http://127.0.0.1:4311/health` **200** in final run |
| Actual dependency size | root `node_modules` **97,710,366 bytes** + server `node_modules` **406,592,081 bytes** = **504,302,447 bytes (0.470 GiB)**, under 2 GiB |

The proxy test created one uniquely named QA user and one pending submission. The store tests created separate QA accounts and one approved QA product. After each test, QA users were suspended, sessions revoked and the approved product archived; records remain for audit. Earlier failed store rehearsals left pending submissions belonging to suspended QA users in the Admin queue. They are clearly named `Store Idea ...` and were retained rather than deleted or silently rewritten. No imported user/product was reset or overwritten. The existing SQLite database and backup remain intact.

## Remaining limitations

1. Browser UI and mobile visual interaction could not be automated in this session: the available Computer Use browser inventory had no browser surface (`iab` was unavailable). Frontend code built and the real proxy API flow passed, but an actual browser click-through and refresh were **not observed**. Use the manual checklist below before considering this step fully verified.
2. Password reset and email verification have Backend APIs but no dedicated Frontend screens in this step. Local development links still appear in the Backend terminal.
3. Historical `scripts/browser-smoke.mjs` checks the retired LocalStorage demo flow and was not used for this integration. The Frontend domain tests still keep the old pure demo rules for regression; runtime no longer imports demo state.
4. This is a development integration result, not a production-readiness or deployment claim. The existing PostgreSQL driver deprecation warning and separate-project restore rehearsal remain documented in `server/docs/SUPABASE_MIGRATION_REPORT.md`.
5. The Backend enforces 120 requests/minute from localhost. A rapid automated flow switching three accounts exhausted this limit before the store refresh logic was reduced. The final 41-check run passed while waiting for fresh rate-limit windows; normal UI requests still receive a visible error when the limit is reached.

## Start and check locally

Terminal 1:

```powershell
cd server
npm run db:check
npm run dev
```

Terminal 2 (project root):

```powershell
npm run dev
```

Open **http://localhost:5173/**. Backend health: **http://127.0.0.1:4311/health**. Use the `localhost` Frontend URL; it matches `APP_ORIGIN` and keeps Cookie/CSRF protections intact. No deploy or database reset is needed.

Manual browser checklist: register a test user → sign out/in → refresh and confirm the session remains; browse/search a market; save, like and review an artifact; submit an idea; sign in as an existing registered Admin to approve it; return to the test user and list the approved artifact; buy it from a second registered user; compare both Wallet balances and Collection pages after refresh; inspect Admin DC adjustments and audit logs. Use QA accounts and virtual DC only. Existing demo identities have no login credentials.

## Files changed

- Frontend: `vite.config.ts`, `package.json`, `.env.example`, `.gitignore`, `vitest.config.ts`, `src/services/api.ts`, `src/services/apiModels.ts`, `src/services/api.test.ts`, `src/vite-env.d.ts`, `src/store/useShop.ts`, `src/types.ts`, `src/main.tsx`, `src/components/Feedback.tsx`, `src/components/ShopLayout.tsx`, `src/components/ProductCard.tsx`, `src/pages/HomePage.tsx`, `src/pages/MarketPage.tsx`, `src/pages/ProductPage.tsx`, `src/pages/PersonalPages.tsx`, `src/pages/AdminPage.tsx`, `src/pages/AuthPage.tsx`, `src/pages/ProfilePage.tsx`, `scripts/test-store-integration.mjs`, `README.md`, `UX-CONTRACT.md`.
- Backend: `server/src/app.ts`, `server/src/openapi.ts`, `server/src/services/economy.ts`, `server/src/app.test.ts`, `server/scripts/test-vite-proxy.mjs`, `server/README.md`, `server/docs/FRONTEND_INTEGRATION_TODO.md`.
- No CSS file, theme file, database schema or migration was changed in this step. The workspace is not a Git checkout, so `git diff` evidence is unavailable.
