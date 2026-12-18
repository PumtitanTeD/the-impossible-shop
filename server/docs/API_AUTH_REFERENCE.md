# Authentication and user API reference

Base URL: `http://127.0.0.1:4311/api/v1`. JSON success: `{ "data": ... }`; error: `{ "data": null, "error": { "code": "...", "message": "..." } }`. Full schemas are in [OpenAPI](../openapi.json).

| Method | Path | Body / purpose |
|---|---|---|
| POST | `/auth/register` | `{username,email,password,displayName?}`; sets HttpOnly cookie |
| POST | `/auth/login` | `{identifier,password}`; identifier is username or email |
| GET | `/auth/me` | Private current user |
| GET | `/auth/csrf` | Returns CSRF value for unsafe authenticated requests |
| POST | `/auth/logout`, `/auth/logout-all` | Revoke current/all sessions |
| GET | `/auth/sessions` | Own active sessions, no token values |
| DELETE | `/auth/sessions/:id` | Revoke own session |
| POST | `/auth/change-password` | `{currentPassword,newPassword}`; revokes all sessions |
| POST | `/auth/forgot-password` | `{email}`; generic response for known/unknown email |
| POST | `/auth/reset-password` | `{token,newPassword}`; token from terminal link |
| POST | `/auth/request-verification`, `/auth/verify-email` | Request link / submit `{token}` |
| GET/PATCH | `/users/me` | Private settings / update allowed profile fields |
| GET | `/users/me/collection`, `/wallet`, `/transactions`, `/wishlist` | Own data only |
| GET | `/users/me/followers`, `/following` | Own relationships |
| GET | `/users/:username`, `/users/:username/collection` | Public visible profile/collection |
| POST/DELETE | `/users/:id/follow` | Follow/unfollow public user |
| POST/DELETE | `/users/me/deactivate`, `/users/me` | Deactivate / soft-delete with password |
| GET | `/admin/users`, `/admin/users/:id` | ADMIN only |
| PATCH | `/admin/users/:id/status`, `/role` | ADMIN only; body `{status}` or `{role}` |
| GET | `/admin/audit-logs`, `/admin/security-audit-logs` | ADMIN only |
| GET/POST | `/admin/reports`, `/admin/reports/:id/resolve` | MODERATOR or ADMIN |
| POST/DELETE | `/products/:id/listing` | List/cancel owned product |
| POST | `/products/:id/purchase` | Buy listed product in one DB transaction |

For every POST/PATCH/PUT/DELETE requiring a logged-in user, include `Cookie: ovl_session=<browser-managed>` and `x-csrf-token: <GET /auth/csrf value>`. Public register/login/forgot/reset/verify endpoints do not require a session or CSRF value. Existing unversioned marketplace paths still work with the same cookie/CSRF rules; `x-demo-user-id` is ignored.

Example with PowerShell (choose a new username/email for each run). Run the whole block in one Terminal; `$api` and `$shopSession` are lost when you open a new Terminal:

```powershell
$api = 'http://127.0.0.1:4311/api/v1'
$body = @{username='explorer01';email='explorer01@example.test';password='LongDemoPassword123!'} | ConvertTo-Json
Invoke-RestMethod "$api/auth/register" -Method Post -ContentType 'application/json' -Body $body -SessionVariable shopSession
$csrf = (Invoke-RestMethod "$api/auth/csrf" -WebSession $shopSession).data.csrfToken
Invoke-RestMethod "$api/users/me/wallet" -WebSession $shopSession
Invoke-RestMethod "$api/auth/logout" -Method Post -WebSession $shopSession -ContentType 'application/json' -Body '{}' -Headers @{'x-csrf-token'=$csrf}
```

Error codes include `VALIDATION_ERROR` (400), `AUTH_REQUIRED`/`SESSION_INVALID`/`INVALID_CREDENTIALS` (401), `CSRF_INVALID`/`ACCOUNT_RESTRICTED`/`FORBIDDEN` (403), `NOT_FOUND` (404), `ACCOUNT_EXISTS`/`CONFLICT`/`INSUFFICIENT_BALANCE` (409), `BODY_TOO_LARGE` (413), `RATE_LIMITED`/`LOGIN_LOCKED` (429). Internal errors never expose stack traces.
