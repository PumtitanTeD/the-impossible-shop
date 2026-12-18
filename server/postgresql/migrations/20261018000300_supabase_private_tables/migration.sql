-- The application uses direct PostgreSQL access only. Keep all user data out of
-- Supabase's public Data API, even on projects with legacy default grants.
DO $$
DECLARE table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'User', 'UserCredential', 'UserProfile', 'UserPreference', 'Session',
    'PasswordResetToken', 'EmailVerificationToken', 'SecurityAuditLog', 'Market',
    'Product', 'Wallet', 'Listing', 'Purchase', 'OwnershipEvent',
    'WalletTransaction', 'Submission', 'Wishlist', 'Like', 'Review', 'Follow',
    'Report', 'AdminAuditLog'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon', table_name);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM authenticated', table_name);
    END IF;
  END LOOP;
END;
$$;

REVOKE EXECUTE ON FUNCTION public."reject_wallet_ledger_mutation"() FROM PUBLIC;
