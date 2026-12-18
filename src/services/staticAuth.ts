import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { authConfiguration } from '../config/supabaseAuth';

let client: SupabaseClient | null = null;

export function staticAuthClient(): SupabaseClient | null {
  if (!authConfiguration.ok) return null;
  if (!client) client = createClient(authConfiguration.url, authConfiguration.publicKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: `ovl111-v3-${authConfiguration.projectRef}-auth`,
    },
  });
  return client;
}

export function authErrorMessage(error: unknown): string {
  const code = typeof error === 'object' && error !== null && 'code' in error ? error.code : undefined;
  switch (code) {
    case 'invalid_credentials': return 'Email or password is incorrect.';
    case 'email_not_confirmed': return 'Please confirm your email before signing in.';
    case 'weak_password': return 'Choose a stronger password.';
    case 'same_password': return 'Choose a password you have not used for this account.';
    case 'otp_expired': return 'This reset link has expired. Request a new link.';
    case 'reauthentication_needed': return 'For security, request a verification code before changing your password.';
    case 'reauthentication_not_valid': return 'Verification code is invalid or expired. Request a new code.';
    case 'session_expired':
    case 'session_not_found': return 'Your session has expired. Please sign in again.';
    case 'user_already_exists':
    case 'email_exists': return 'This email may already be registered. Try signing in.';
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit': return 'Too many attempts. Please wait and try again.';
    default: return 'Account request failed. Please try again.';
  }
}
