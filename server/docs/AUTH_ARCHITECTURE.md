# Authentication architecture (local v2)

`/api/v1/auth/register` creates a registered User, credential, profile, preferences, one Wallet and one initial ledger entry in one Prisma transaction. Historic `DEMO` users keep their products and DC history but have no credential and cannot acquire a session. Registration uses a new UUID; there is no automatic identity mapping.

Passwords are Argon2id hashes (19 MiB, 2 iterations, parallelism 1). A successful register or login creates 32 random bytes for the session cookie. SQLite stores only SHA-256 of that token. `ovl_session` is HttpOnly, SameSite=Strict, Path=/ and Secure on HTTPS. Sessions expire on the server after `SESSION_HOURS` (default 168), and logout/password changes/reset/status changes revoke them in the database.

For a state-changing authenticated request, call `GET /api/v1/auth/csrf` with the session cookie and send the returned value in `x-csrf-token`. Only its hash is stored. Cross-origin `Origin` and cross-site Fetch Metadata requests are rejected. CORS is not enabled. A browser request without an Origin still needs the CSRF value, except public registration/login/reset/verification endpoints, which require JSON and reject cross-site browser headers.

Reset and verification tokens are random, hashed in SQLite, expire after 30 minutes and 24 hours respectively, and are single-use. The local Terminal Mail Adapter prints links only in the backend terminal. API responses never contain these tokens. The server refuses `NODE_ENV=production` because HTTPS and real email delivery are not configured.

Login uses the same error for unknown accounts, bad passwords, and inactive accounts. It verifies a dummy Argon2id hash for unknown identifiers and locks an identifier/IP pair after five failures for 15 minutes. The global API limit is 120 requests per minute per IP. These in-memory counters reset on server restart; a public deployment would require additional controls and review.

Only the local interactive `npm run admin:bootstrap` command creates the first registered ADMIN. It asks for a password without echoing it and refuses to run when an active registered admin already exists. The old `admin` Demo user has no password and cannot log in.
