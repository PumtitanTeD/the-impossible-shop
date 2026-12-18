# RBAC matrix

Role comes from SQLite after resolving the session cookie. Headers such as `x-demo-user-id`, `x-demo-role` and request body `userId` are not identity proof.

| Action | USER | MODERATOR | ADMIN |
|---|:---:|:---:|:---:|
| Own profile, collection, wallet, wishlist, sessions | Yes | Yes | Yes |
| Purchase, list owned product, submit idea, review, follow | Yes | Yes | Yes |
| View and resolve reports | No | Yes | Yes |
| View transaction and audit history for all users | No | No | Yes |
| Approve/reject submissions and manage markets/products | No | No | Yes |
| View private admin user records, suspend/ban, change role | No | No | Yes |

All actions require status ACTIVE and a registered account. Each private record query is scoped to the session User ID. Staff actions record an AdminAuditLog. Password changes, registration, verification and account deletion record SecurityAuditLog entries without secrets.
