# User system

Registered accounts have a unique lowercase username and email. Public responses expose username, display name, avatar URL, bio, creation date and counts for created/owned items and followers. Private `/api/v1/users/me` includes email, verification state, preferences and account status. Password hashes, session hashes and token hashes are never returned.

Users may update their own username, display name, avatar, bio, visibility and theme. PUBLIC profiles and collections are visible by username; PRIVATE profiles return 404 to other users. Follow lists are available to their owner. Existing product creator/owner IDs remain visible as marketplace attribution, while private account settings stay private.

Self-deactivation changes status to SUSPENDED, cancels active listings and revokes sessions. An ADMIN can restore ACTIVE status. Account deletion requires the current password, removes credential/profile/preferences, revokes sessions, cancels listings and marks the User DELETED. The User row, purchases, ownership history, wallet ledger and audit trail remain for marketplace integrity. The public name becomes `Deleted explorer`. This is a soft deletion and is documented as such.

Account statuses are ACTIVE, SUSPENDED, BANNED and DELETED. Suspended and banned users cannot log in or create new marketplace transactions. Status is checked when resolving each session and again inside the purchase/listing transaction. Initial wallet DC is set by `INITIAL_WALLET_DC` (default 10000) when the registered User is created; duplicate registration cannot create a second credit.
