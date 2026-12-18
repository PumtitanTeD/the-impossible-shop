import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => ({
  getSession: vi.fn(),
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  signOut: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  updateUser: vi.fn(),
  reauthenticate: vi.fn(),
  onAuthStateChange: vi.fn(),
  unsubscribe: vi.fn(),
}));

vi.mock('../config/supabaseAuth', () => ({ authConfiguration: { ok: true, url: 'https://example.supabase.co', publicKey: 'sb_publishable_example', projectRef: 'example' } }));
vi.mock('../services/staticAuth', () => ({
  staticAuthClient: () => ({ auth: {
    onAuthStateChange: fake.onAuthStateChange,
    getSession: fake.getSession,
    signInWithPassword: fake.signInWithPassword,
    signUp: fake.signUp,
    signOut: fake.signOut,
    resetPasswordForEmail: fake.resetPasswordForEmail,
    updateUser: fake.updateUser,
    reauthenticate: fake.reauthenticate,
  } }),
  authErrorMessage: () => 'Account request failed. Please try again.',
}));

import { useStaticAuth } from './useStaticAuth';

const user = { id: 'account-1', email: 'collector@example.com' };

describe('V3 session behavior', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fake.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: fake.unsubscribe } } });
    useStaticAuth.setState({ user: null, recoveryUserId: null, ready: false, busy: false });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('restores a session after page initialization and signs out', async () => {
    fake.getSession.mockResolvedValue({ data: { session: { user } }, error: null });
    fake.signOut.mockResolvedValue({ error: null });
    const stop = useStaticAuth.getState().initialize();
    await vi.waitFor(() => expect(useStaticAuth.getState().user?.id).toBe(user.id));
    expect(useStaticAuth.getState().ready).toBe(true);
    expect((await useStaticAuth.getState().signOut()).ok).toBe(true);
    expect(useStaticAuth.getState().user).toBeNull();
    stop();
    expect(fake.unsubscribe).toHaveBeenCalledOnce();
  });

  it('does not claim a login succeeded when Supabase rejects it', async () => {
    fake.signInWithPassword.mockResolvedValue({ data: { user: null }, error: { code: 'invalid_credentials' } });
    const outcome = await useStaticAuth.getState().signIn('collector@example.com', 'incorrect');
    expect(outcome.ok).toBe(false);
    expect(useStaticAuth.getState().user).toBeNull();
  });

  it('sets the signed-in user only after a successful password login', async () => {
    fake.signInWithPassword.mockResolvedValue({ data: { user }, error: null });
    const outcome = await useStaticAuth.getState().signIn('collector@example.com', 'password');
    expect(outcome).toMatchObject({ ok: true, signedIn: true });
    expect(useStaticAuth.getState().user?.id).toBe(user.id);
  });

  it('treats signup without a session as pending email confirmation', async () => {
    vi.stubGlobal('window', { location: { origin: 'https://v3.example.com' } });
    fake.signUp.mockResolvedValue({ data: { session: null }, error: null });
    const outcome = await useStaticAuth.getState().signUp('collector@example.com', 'password');
    expect(outcome).toMatchObject({ ok: true, signedIn: false });
    expect(useStaticAuth.getState().user).toBeNull();
    expect(fake.signUp).toHaveBeenCalledWith(expect.objectContaining({ options: { emailRedirectTo: 'https://v3.example.com/login' } }));
  });

  it('requests a reset email with the V3 reset route and a generic success notice', async () => {
    vi.stubGlobal('window', { location: { origin: 'https://v3.example.com' } });
    fake.resetPasswordForEmail.mockResolvedValue({ error: null });
    const outcome = await useStaticAuth.getState().requestPasswordReset('collector@example.com');
    expect(fake.resetPasswordForEmail).toHaveBeenCalledWith('collector@example.com', { redirectTo: 'https://v3.example.com/reset-password' });
    expect(outcome.ok).toBe(true);
    expect(outcome.message).not.toContain('collector@example.com');
  });

  it('reports a reset email failure without claiming that a link was sent', async () => {
    vi.stubGlobal('window', { location: { origin: 'https://v3.example.com' } });
    fake.resetPasswordForEmail.mockResolvedValue({ error: { code: 'over_email_send_rate_limit' } });
    const outcome = await useStaticAuth.getState().requestPasswordReset('collector@example.com');
    expect(outcome.ok).toBe(false);
    expect(outcome.message).toBe('Account request failed. Please try again.');
    expect(useStaticAuth.getState().busy).toBe(false);
  });

  it('does not update a password from a direct route visit without a recovery event', async () => {
    useStaticAuth.setState({ user: user as never, ready: true });
    const outcome = await useStaticAuth.getState().resetPassword('new-password');
    expect(outcome.ok).toBe(false);
    expect(fake.updateUser).not.toHaveBeenCalled();
  });

  it('updates the password only after a recovery event and clears recovery access', async () => {
    fake.getSession.mockResolvedValue({ data: { session: null }, error: null });
    const stop = useStaticAuth.getState().initialize();
    await vi.waitFor(() => expect(useStaticAuth.getState().ready).toBe(true));
    fake.onAuthStateChange.mock.calls[0][0]('PASSWORD_RECOVERY', { user });
    expect(useStaticAuth.getState().recoveryUserId).toBe(user.id);
    fake.updateUser.mockResolvedValue({ error: null });
    const outcome = await useStaticAuth.getState().resetPassword('new-password');
    expect(fake.updateUser).toHaveBeenCalledWith({ password: 'new-password' });
    expect(outcome.ok).toBe(true);
    expect(useStaticAuth.getState().recoveryUserId).toBeNull();
    stop();
  });

  it('keeps recovery access after a rejected new password so it can be retried', async () => {
    useStaticAuth.setState({ user: user as never, recoveryUserId: user.id, ready: true });
    fake.updateUser.mockResolvedValue({ error: { code: 'weak_password' } });
    const outcome = await useStaticAuth.getState().resetPassword('weak');
    expect(outcome.ok).toBe(false);
    expect(outcome.message).toBe('Account request failed. Please try again.');
    expect(useStaticAuth.getState().recoveryUserId).toBe(user.id);
  });

  it('saves only display_name metadata and updates the current account after success', async () => {
    useStaticAuth.setState({ user: user as never, ready: true });
    fake.updateUser.mockResolvedValue({ data: { user: { ...user, user_metadata: { display_name: 'Moon Walker' } } }, error: null });
    const outcome = await useStaticAuth.getState().saveDisplayName(' Moon Walker ');
    expect(fake.updateUser).toHaveBeenCalledWith({ data: { display_name: 'Moon Walker' } });
    expect(outcome.ok).toBe(true);
    expect(useStaticAuth.getState().user?.user_metadata.display_name).toBe('Moon Walker');
  });

  it('rejects invalid names and keeps the old account after a failed save', async () => {
    useStaticAuth.setState({ user: user as never, ready: true });
    expect((await useStaticAuth.getState().saveDisplayName(' ')).ok).toBe(false);
    expect(fake.updateUser).not.toHaveBeenCalled();
    fake.updateUser.mockResolvedValue({ data: { user: null }, error: { code: 'session_expired' } });
    expect((await useStaticAuth.getState().saveDisplayName('New Name')).ok).toBe(false);
    expect(useStaticAuth.getState().user?.id).toBe(user.id);
  });

  it('does not show an earlier account after the session expires or switches', async () => {
    fake.getSession.mockResolvedValue({ data: { session: { user } }, error: null });
    const stop = useStaticAuth.getState().initialize();
    await vi.waitFor(() => expect(useStaticAuth.getState().user?.id).toBe(user.id));
    const callback = fake.onAuthStateChange.mock.calls[0][0];
    callback('SIGNED_OUT', null);
    expect(useStaticAuth.getState().user).toBeNull();
    callback('SIGNED_IN', { user: { id: 'account-2', email: 'other@example.com' } });
    expect(useStaticAuth.getState().user?.id).toBe('account-2');
    stop();
  });

  it('requires the current password and sends it to Supabase for a password change', async () => {
    useStaticAuth.setState({ user: user as never, ready: true });
    expect((await useStaticAuth.getState().changePassword('', 'NewPassword42')).ok).toBe(false);
    expect((await useStaticAuth.getState().changePassword('old', 'short')).ok).toBe(false);
    expect(fake.updateUser).not.toHaveBeenCalled();
    fake.updateUser.mockResolvedValue({ data: { user }, error: null });
    const outcome = await useStaticAuth.getState().changePassword('old-password', 'NewPassword42');
    expect(outcome.ok).toBe(true);
    expect(fake.updateUser).toHaveBeenCalledWith({ current_password: 'old-password', password: 'NewPassword42' });
  });

  it('handles the Supabase reauthentication requirement and sends the nonce only when provided', async () => {
    useStaticAuth.setState({ user: user as never, ready: true });
    fake.updateUser.mockResolvedValueOnce({ data: { user: null }, error: { code: 'reauthentication_needed' } })
      .mockResolvedValueOnce({ data: { user }, error: null });
    const first = await useStaticAuth.getState().changePassword('old-password', 'NewPassword42');
    expect(first).toMatchObject({ ok: false, reauthenticationRequired: true });
    fake.reauthenticate.mockResolvedValue({ error: null });
    expect((await useStaticAuth.getState().requestReauthentication()).ok).toBe(true);
    expect(fake.reauthenticate).toHaveBeenCalledOnce();
    expect((await useStaticAuth.getState().changePassword('old-password', 'NewPassword42', ' 123456 ')).ok).toBe(true);
    expect(fake.updateUser).toHaveBeenLastCalledWith({ current_password: 'old-password', password: 'NewPassword42', nonce: '123456' });
  });

  it('does not replace account B with a late profile response for account A', async () => {
    useStaticAuth.setState({ user: user as never, ready: true });
    let complete!: (result: unknown) => void;
    fake.updateUser.mockImplementation(() => new Promise(resolve => { complete = resolve; }));
    const saving = useStaticAuth.getState().saveDisplayName('New Name');
    useStaticAuth.setState({ user: { id: 'account-2', email: 'other@example.com' } as never });
    complete({ data: { user: { ...user, user_metadata: { display_name: 'New Name' } } }, error: null });
    expect((await saving).ok).toBe(false);
    expect(useStaticAuth.getState().user?.id).toBe('account-2');
  });
});
