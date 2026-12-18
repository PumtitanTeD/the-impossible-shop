import { useState, type FormEvent } from 'react';
import type { User } from '@supabase/supabase-js';
import { displayNameFor, validateNewPassword } from '../features/account/staticAccount';
import { useStaticAuth } from '../store/useStaticAuth';

function MemberSettings({ user }: { user: User }) {
  const busy = useStaticAuth(state => state.busy);
  const changePassword = useStaticAuth(state => state.changePassword);
  const requestReauthentication = useStaticAuth(state => state.requestReauthentication);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [nonce, setNonce] = useState('');
  const [needsCode, setNeedsCode] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(''); setNotice('');
    if (newPassword !== confirmation) { setError('Passwords do not match.'); return; }
    const validation = validateNewPassword(newPassword);
    if (validation) { setError(validation); return; }
    const outcome = await changePassword(currentPassword, newPassword, needsCode ? nonce : undefined);
    if (!outcome.ok) { setNeedsCode(Boolean(outcome.reauthenticationRequired) || needsCode); setError(outcome.message); return; }
    setCurrentPassword(''); setNewPassword(''); setConfirmation(''); setNonce(''); setNeedsCode(false);
    setNotice(outcome.message);
  };

  const sendCode = async () => {
    setError(''); setNotice('');
    const outcome = await requestReauthentication();
    if (outcome.ok) setNotice(outcome.message);
    else setError(outcome.message);
  };

  return <div className="account-page v3-account-page">
    <div className="account-breadcrumb">Account <span aria-hidden="true">/</span> Settings</div>
    <div className="page-title v3-account-title"><span className="account-eyebrow">Your account</span><h1>Account settings</h1><p>Review your account and update its security.</p></div>
    <section className="account-panel v3-account-section" aria-labelledby="settings-info-title"><h2 id="settings-info-title">Account information</h2><dl className="v3-account-details"><div><dt>Email</dt><dd>{user.email || 'Unavailable'}</dd></div><div><dt>Display name</dt><dd>{displayNameFor(user)}</dd></div><div><dt>Email verification</dt><dd>{user.email_confirmed_at ? 'Verified' : 'Not verified'}</dd></div></dl></section>
    <section className="account-panel v3-account-section" aria-labelledby="settings-security-title"><h2 id="settings-security-title">Security</h2><p className="account-muted">Enter your current password and choose a new one. Your account may also require an email verification code.</p>
      <form className="v3-account-form" onSubmit={event => void submit(event)}>
        <label htmlFor="v3-current-password">Current password<input id="v3-current-password" type="password" required autoComplete="current-password" value={currentPassword} onChange={event => setCurrentPassword(event.target.value)}/></label>
        <label htmlFor="v3-new-password">New password<input id="v3-new-password" type="password" required minLength={8} autoComplete="new-password" value={newPassword} onChange={event => setNewPassword(event.target.value)}/></label>
        <label htmlFor="v3-confirm-password">Confirm new password<input id="v3-confirm-password" type="password" required minLength={8} autoComplete="new-password" value={confirmation} onChange={event => setConfirmation(event.target.value)}/></label>
        {needsCode && <div className="v3-account-code"><label htmlFor="v3-password-nonce">Verification code<input id="v3-password-nonce" type="text" autoComplete="one-time-code" inputMode="numeric" value={nonce} onChange={event => setNonce(event.target.value)} required/></label><button className="button button-quiet" type="button" disabled={busy} onClick={() => void sendCode()}>{busy ? 'Please wait…' : 'Send verification code'}</button></div>}
        {error && <p className="account-error" role="alert">{error}</p>}
        {notice && <p className="auth-notice" role="status">{notice}</p>}
        <button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Updating…' : 'Change password'}</button>
      </form>
    </section>
  </div>;
}

export function StaticAccountSettingsPage() {
  const user = useStaticAuth(state => state.user);
  const ready = useStaticAuth(state => state.ready);
  if (!ready || !user) return <div className="container inner-page" role="status">Checking your session…</div>;
  return <MemberSettings key={user.id} user={user}/>;
}
