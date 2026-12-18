# Admin wallet API

Base URL: `http://127.0.0.1:4311/api/v1/admin`. All four endpoints require an active Admin session cookie. POST additionally requires `x-csrf-token` and `Idempotency-Key`. The Backend is localhost only and returns `{ "data": ... }` on success or `{ "data": null, "error": { "code": "...", "message": "..." } }` on failure.

| Method | Path | Purpose |
|---|---|---|
| GET | `/users/:userId/wallet` | Current balance, user kind and status |
| GET | `/users/:userId/wallet/transactions?page=1&limit=20` | Full wallet ledger for one user, including purchases and grants |
| POST | `/users/:userId/wallet/adjustments` | Credit or debit one active registered wallet |
| GET | `/wallet/adjustments` | Search and paginate Admin adjustments only |

POST JSON body:

```json
{
  "type": "ADMIN_REWARD",
  "amount": 100,
  "reason": "Creative contest reward",
  "referenceId": "contest-2026-01"
}
```

`type` also accepts `ADMIN_COMPENSATION`, `ADMIN_CREDIT_ADJUSTMENT` and `ADMIN_DEBIT_ADJUSTMENT`. The `reason` must contain 5–500 characters after trimming. `referenceId` is optional, 1–100 characters, and may point to an earlier transaction ID. Extra body properties are rejected. For a new adjustment the status is `201` and `replayed` is `false`; an identical replay returns `200` and `replayed` is `true`.

Illustrative response for a wallet initially holding 10,000 DC:

```json
{
  "data": {
    "transactionId": "example-transaction-id",
    "targetUserId": "example-user-id",
    "adminActorId": "example-admin-id",
    "type": "ADMIN_REWARD",
    "amount": 100,
    "balanceBefore": 10000,
    "balanceAfter": 10100,
    "reason": "Creative contest reward",
    "referenceId": "contest-2026-01",
    "createdAt": "2026-10-18T00:00:00.000Z",
    "replayed": false
  }
}
```

Search parameters for `GET /wallet/adjustments`: `userId`, `type`, `from`, `to`, `reason`, `referenceId`, `adminActorId`, `page`, `limit`. Dates must be ISO 8601 timestamps with timezone, such as `2026-10-18T00:00:00Z`. `reason` is a substring search. Pagination defaults to page 1 and 20 rows; maximum limit is 100. The response has `meta.total`, `meta.page` and `meta.limit`. User transaction history includes the signed `delta`; older seed/purchase rows have `balanceBefore: null` because that field was introduced in this migration.

Errors include `400 VALIDATION_ERROR`, `401 AUTH_REQUIRED`, `403 FORBIDDEN` or `CSRF_INVALID`, `404 NOT_FOUND`, `409 ACCOUNT_RESTRICTED`, `INSUFFICIENT_BALANCE`, `BALANCE_LIMIT` or `IDEMPOTENCY_CONFLICT`, and `429 RATE_LIMITED`. No request accepts a client-selected balance or actor ID. A failed adjustment leaves wallet, ledger and audit unchanged.

## Test in PowerShell without Frontend

Start the Backend in another Terminal from `server/` with `npm run dev`. If needed, create the first Admin with `npm run admin:bootstrap` while the Backend is stopped. Use the Admin credentials you chose there. Run the whole block below in **one PowerShell Terminal**; variables and cookie sessions do not carry into a new Terminal.

```powershell
$api = 'http://127.0.0.1:4311/api/v1'
$adminLogin = @{identifier='YOUR_ADMIN_USERNAME';password='YOUR_ADMIN_PASSWORD'} | ConvertTo-Json
Invoke-RestMethod "$api/auth/login" -Method Post -ContentType 'application/json' -Body $adminLogin -SessionVariable adminSession
$csrf = (Invoke-RestMethod "$api/auth/csrf" -WebSession $adminSession).data.csrfToken

$name = 'dcuser' + [guid]::NewGuid().ToString('N').Substring(0,8)
$memberBody = @{username=$name;email="$name@example.test";password='LocalDemoPassword123!'} | ConvertTo-Json
$member = Invoke-RestMethod "$api/auth/register" -Method Post -ContentType 'application/json' -Body $memberBody -SessionVariable memberSession
$targetId = $member.data.id

$reward = @{type='ADMIN_REWARD';amount=100;reason='Creative contest reward';referenceId='contest-2026-01'} | ConvertTo-Json
$key = [guid]::NewGuid().ToString()
$headers = @{'x-csrf-token'=$csrf;'Idempotency-Key'=$key}
Invoke-RestMethod "$api/admin/users/$targetId/wallet/adjustments" -Method Post -WebSession $adminSession -ContentType 'application/json' -Headers $headers -Body $reward
Invoke-RestMethod "$api/admin/users/$targetId/wallet/adjustments" -Method Post -WebSession $adminSession -ContentType 'application/json' -Headers $headers -Body $reward
Invoke-RestMethod "$api/admin/users/$targetId/wallet" -WebSession $adminSession
Invoke-RestMethod "$api/admin/users/$targetId/wallet/transactions" -WebSession $adminSession
Invoke-RestMethod "$api/admin/wallet/adjustments?userId=$targetId&type=ADMIN_REWARD" -WebSession $adminSession
```

The first POST should return `balanceAfter: 10100` and `replayed: false`. The second returns the same `transactionId`, `replayed: true`, and the balance remains 10,100 DC. To test a debit, generate a **new** `$key`, change `type` to `ADMIN_DEBIT_ADJUSTMENT`, choose a positive `amount` no greater than the current balance, and provide a reason. To correct an earlier adjustment, set `referenceId` to its `transactionId` and use a new idempotency key.
