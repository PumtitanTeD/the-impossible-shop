import { create } from 'zustand';
import type { User } from '@supabase/supabase-js';
import { authConfiguration } from '../config/supabaseAuth';
import { authErrorMessage, staticAuthClient } from '../services/staticAuth';
import { validateDisplayName, validateNewPassword } from '../features/account/staticAccount';

type AuthResult = { ok: boolean; message: string; signedIn?: boolean; reauthenticationRequired?: boolean };
type StaticAuthState = {
  user: User | null;
  recoveryUserId: string | null;
  ready: boolean;
  busy: boolean;
  initialize: () => () => void;
  signUp: (email: string, password: string) => Promise<AuthResult>;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signOut: () => Promise<AuthResult>;
  requestPasswordReset: (email: string) => Promise<AuthResult>;
  resetPassword: (password: string) => Promise<AuthResult>;
  saveDisplayName: (name: string) => Promise<AuthResult>;
  requestReauthentication: () => Promise<AuthResult>;
  changePassword: (currentPassword: string, newPassword: string, nonce?: string) => Promise<AuthResult>;
};

const unavailable = (): AuthResult => ({ ok: false, message: authConfiguration.ok ? 'Account access is unavailable.' : authConfiguration.message });

export const useStaticAuth = create<StaticAuthState>((set, get) => ({
  user: null,
  recoveryUserId: null,
  ready: !authConfiguration.ok,
  busy: false,
  initialize: () => {
    const client = staticAuthClient();
    if (!client) { set({ ready: true }); return () => undefined; }
    let active = true;
    const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
      if (active) set(state => ({
        user: session?.user ?? null,
        ready: true,
        recoveryUserId: event === 'PASSWORD_RECOVERY' ? session?.user.id ?? null
          : event === 'SIGNED_OUT' || event === 'SIGNED_IN' ? null
            : state.recoveryUserId === session?.user.id ? state.recoveryUserId : null,
      }));
    });
    void client.auth.getSession().then(({ data, error }) => {
      if (active) set(state => {
        const user = error ? null : data.session?.user ?? null;
        return { user, ready: true, recoveryUserId: state.recoveryUserId === user?.id ? state.recoveryUserId : null };
      });
    }).catch(() => { if (active) set({ user: null, recoveryUserId: null, ready: true }); });
    return () => { active = false; subscription.unsubscribe(); };
  },
  signUp: async (email, password) => {
    const client = staticAuthClient();
    if (!client) return unavailable();
    set({ busy: true });
    try {
      const { data, error } = await client.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/login` } });
      if (error) return { ok: false, message: authErrorMessage(error) };
      if (data.session?.user) set({ user: data.session.user, recoveryUserId: null });
      return { ok: true, signedIn: Boolean(data.session), message: data.session ? 'Account created and signed in.' : 'If this address can register, check your email for a confirmation link, then sign in.' };
    } catch (error) { return { ok: false, message: authErrorMessage(error) }; }
    finally { set({ busy: false }); }
  },
  signIn: async (email, password) => {
    const client = staticAuthClient();
    if (!client) return unavailable();
    set({ busy: true });
    try {
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error) return { ok: false, message: authErrorMessage(error) };
      set({ user: data.user, recoveryUserId: null });
      return { ok: true, signedIn: true, message: 'Signed in.' };
    } catch (error) { return { ok: false, message: authErrorMessage(error) }; }
    finally { set({ busy: false }); }
  },
  signOut: async () => {
    const client = staticAuthClient();
    if (!client) return unavailable();
    set({ busy: true });
    try {
      const { error } = await client.auth.signOut();
      if (error) return { ok: false, message: authErrorMessage(error) };
      set({ user: null, recoveryUserId: null });
      return { ok: true, message: 'Signed out.' };
    } catch (error) { return { ok: false, message: authErrorMessage(error) }; }
    finally { set({ busy: false }); }
  },
  requestPasswordReset: async email => {
    const client = staticAuthClient();
    if (!client) return unavailable();
    set({ busy: true });
    try {
      const { error } = await client.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) return { ok: false, message: authErrorMessage(error) };
      return { ok: true, message: 'If an account exists for this email, a password reset link is on its way. Check your inbox.' };
    } catch (error) { return { ok: false, message: authErrorMessage(error) }; }
    finally { set({ busy: false }); }
  },
  resetPassword: async password => {
    const client = staticAuthClient();
    if (!client) return unavailable();
    const { user, recoveryUserId } = get();
    if (!user || recoveryUserId !== user.id) return { ok: false, message: 'This reset link is invalid or expired. Request a new link.' };
    set({ busy: true });
    try {
      const { error } = await client.auth.updateUser({ password });
      if (error) return { ok: false, message: authErrorMessage(error) };
      set({ recoveryUserId: null });
      return { ok: true, message: 'Password updated. Sign out, then sign in with your new password.' };
    } catch (error) { return { ok: false, message: authErrorMessage(error) }; }
    finally { set({ busy: false }); }
  },
  saveDisplayName: async name => {
    const client = staticAuthClient();
    if (!client) return unavailable();
    const userId = get().user?.id;
    if (!userId) return { ok: false, message: 'Sign in to edit your profile.' };
    const validation = validateDisplayName(name);
    if (validation) return { ok: false, message: validation };
    set({ busy: true });
    try {
      const { data, error } = await client.auth.updateUser({ data: { display_name: name.trim() } });
      if (error) return { ok: false, message: authErrorMessage(error) };
      if (get().user?.id !== userId || data.user?.id !== userId) return { ok: false, message: 'Account changed before the profile was saved. Please reload.' };
      set({ user: data.user });
      return { ok: true, message: 'Profile saved.' };
    } catch (error) { return { ok: false, message: authErrorMessage(error) }; }
    finally { set({ busy: false }); }
  },
  requestReauthentication: async () => {
    const client = staticAuthClient();
    if (!client) return unavailable();
    const userId = get().user?.id;
    if (!userId) return { ok: false, message: 'Sign in to change your password.' };
    set({ busy: true });
    try {
      const { error } = await client.auth.reauthenticate();
      if (error) return { ok: false, message: authErrorMessage(error) };
      if (get().user?.id !== userId) return { ok: false, message: 'Account changed. Please sign in again.' };
      return { ok: true, message: 'A verification code was sent to your account email. Enter it below.' };
    } catch (error) { return { ok: false, message: authErrorMessage(error) }; }
    finally { set({ busy: false }); }
  },
  changePassword: async (currentPassword, newPassword, nonce) => {
    const client = staticAuthClient();
    if (!client) return unavailable();
    const userId = get().user?.id;
    if (!userId) return { ok: false, message: 'Sign in to change your password.' };
    const validation = validateNewPassword(newPassword);
    if (validation) return { ok: false, message: validation };
    if (!currentPassword) return { ok: false, message: 'Enter your current password.' };
    set({ busy: true });
    try {
      const { data, error } = await client.auth.updateUser({
        current_password: currentPassword,
        password: newPassword,
        ...(nonce ? { nonce: nonce.trim() } : {}),
      });
      if (error) return {
        ok: false,
        message: authErrorMessage(error),
        reauthenticationRequired: error.code === 'reauthentication_needed' || error.code === 'reauthentication_not_valid',
      };
      if (get().user?.id !== userId || data.user?.id !== userId) return { ok: false, message: 'Account changed before the password was updated. Please sign in again.' };
      set({ user: data.user });
      return { ok: true, message: 'Password updated.' };
    } catch (error) { return { ok: false, message: authErrorMessage(error) }; }
    finally { set({ busy: false }); }
  },
}));
