# Frontend integration TODO

> Historical pre-integration checklist. Current implementation and remaining verification items are in [INTEGRATION_REPORT.md](../../INTEGRATION_REPORT.md).

No Frontend files were changed in this phase. Before integration:

1. Replace the local `x-demo-user-id` selector with Register/Login/Logout screens and an in-memory UI state derived from `GET /api/v1/auth/me`.
2. Use browser-managed HttpOnly session cookies. Never copy the session cookie or reset token into localStorage.
3. Fetch `GET /api/v1/auth/csrf` after authentication and attach `x-csrf-token` to unsafe API requests.
4. Display registration verification/reset flows; in local development read links from the Backend terminal. No mail provider is connected.
5. Reconcile localStorage collections and Dream Coin balances with the server account. Historic Demo IDs have no automatic mapping or ownership claim flow.
6. Use versioned `/api/v1` endpoints for account and commerce flows; decide how to phase out the existing unversioned marketplace endpoints.
7. If Frontend and Backend use different origins during development, design a narrow explicit CORS policy before enabling credentialed requests. Current Backend intentionally has no CORS support.

## Audit handoff (2026-10-18)

- Backend now exposes only Demo accounts from `/demo-users`; authenticated account identity must come from `/api/v1/auth/me`.
- API responses use `Cache-Control: no-store`; do not cache wallet, session or Admin responses in browser storage.
- `page` must be 1–100,000 and `limit` 1–100. Handle `400 VALIDATION_ERROR` in pagination UI.
- Test the exact Vite origin, cookie scope, CSRF refresh, private profiles, 401/403/409 responses and concurrent purchase feedback in a real browser. The current Backend intentionally rejects cross-origin requests until the origin contract is selected.
- Root Frontend dependency audit still reports 2 critical and 1 moderate findings in development test tooling. Resolve these in a separate Frontend-authorized change; Backend dependency audit is clear.
- A full route inventory is available at `/openapi.json`; keep server-owned wallet/ownership as the source of truth. Dream Coins remain fictional and have no real-world monetary value.
