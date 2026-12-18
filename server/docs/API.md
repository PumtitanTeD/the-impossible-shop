# Marketplace API reference

Base URL `http://127.0.0.1:4311`. Responses use `{ "data": ... }` and paged lists add `meta: { total, page, limit }`. Errors use `{ "data": null, "error": { "code": "...", "message": "..." } }`. The full operation and input list is in [OpenAPI](../openapi.json). Account routes are documented in [API_AUTH_REFERENCE.md](API_AUTH_REFERENCE.md).

Read-only public routes: `/health`, `/openapi.json`, `/markets`, `/markets/:id`, `/products`, `/products/:id`, `/products/:id/ownership`, `/rankings`, `/products/:id/reviews`. `GET /products` supports `q`, `marketId`, `rarity`, `listed`, `ownerId`, `sort`, `page`, `limit`.

Existing marketplace routes remain available for compatibility: `/me/wallet`, `/me/wallet/transactions`, `/me/purchases`, `/me/submissions`, `/me/wishlist`, `/me/following`, `/users/:id/collection`, `/submissions`, `/products/:id/listing`, `/products/:id/purchase`, `/products/:id/like`, `/products/:id/review`, `/products/:id/reports`, `/creators/:id/follow` and `/admin/*`. Private reads need a valid `ovl_session` cookie. Unsafe methods also need `x-csrf-token` from `/api/v1/auth/csrf`.

Versioned aliases are available for `/api/v1/products/:id/purchase` and `/api/v1/products/:id/listing`; the purchase/listing payloads and response shapes match the unversioned routes. All user IDs used for purchases and collection mutations come from the session. Passing `x-demo-user-id`, `role`, `ownerId` or a wallet balance in a request cannot change the acting user.

Admin marketplace routes require an authenticated ADMIN role. Report review and resolution allow MODERATOR or ADMIN. Demo accounts from the initial seed cannot authenticate. Public collection visibility for registered users follows their profile setting.

`POST /products/:id/purchase` accepts `{}`. `POST /products/:id/listing` accepts `{ "price": 850 }`. A successful purchase changes Listing status, buyer/seller wallets, WalletTransactions, Purchase and OwnershipEvent in one database transaction. Typical errors: `AUTH_REQUIRED` 401, `CSRF_INVALID` 403, `SELF_PURCHASE` 403, `INSUFFICIENT_BALANCE` 409, `CONFLICT` 409, `RATE_LIMITED` 429.
