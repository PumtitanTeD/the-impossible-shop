import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { authConfiguration } from '../config/supabaseAuth';
import { useStaticAuth } from '../store/useStaticAuth';

export function StaticPasswordRecoveryPage({ mode }: { mode: 'request' | 'reset' }) {
  const navigate = useNavigate();
  const user = useStaticAuth(state => state.user);
  const recoveryUserId = useStaticAuth(state => state.recoveryUserId);
  const ready = useStaticAuth(state => state.ready);
  const busy = useStaticAuth(state => state.busy);
  const requestPasswordReset = useStaticAuth(state => state.requestPasswordReset);
  const resetPassword = useStaticAuth(state => state.resetPassword);
  const signOut = useStaticAuth(state => state.signOut);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [finished, setFinished] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(''); setNotice('');
    if (mode === 'reset' && password !== confirmation) { setError('Passwords do not match.'); return; }
    const outcome = mode === 'request' ? await requestPasswordReset(email.trim()) : await resetPassword(password);
    if (!outcome.ok) { setError(outcome.message); return; }
    setNotice(outcome.message);
    if (mode === 'reset') { setPassword(''); setConfirmation(''); setFinished(true); }
  };

  const returnToLogin = async () => {
    setError('');
    const outcome = await signOut();
    if (outcome.ok) navigate('/login', { replace: true });
    else setError(outcome.message);
  };

  const canReset = ready && user && recoveryUserId === user.id;
  return <div className="auth-page">
    <div className="auth-portal" aria-hidden="true"><div className="auth-portal-copy"><span>More than objects</span><p>A gateway to other realities.</p></div><div className="auth-portal-bottom">Rare curiosities. Impossible stories.</div></div>
    <div className="auth-panel-wrap"><section className="auth-panel" aria-labelledby="auth-title">
      <div className="auth-brand"><span className="auth-brand-mark" aria-hidden="true">✧</span><span>OVL111</span><h1 id="auth-title">{mode === 'request' ? 'Forgot password' : 'Set a new password'}</h1><p>Artifacts · Worlds · Possibilities</p></div>
      {mode === 'request' ? <>
        <p className="auth-intro">Enter your account email and we’ll send you a link to reset your password.</p>
        {!authConfiguration.ok && <p className="auth-error" role="alert">{authConfiguration.message}</p>}
        <form className="auth-form" onSubmit={event => void submit(event)}>
          <label htmlFor="recovery-email">Email address<input id="recovery-email" required type="email" maxLength={254} autoComplete="email" value={email} onChange={event => setEmail(event.target.value)}/></label>
          {error && <p className="auth-error" role="alert">{error}</p>}
          {notice && <p className="auth-notice" role="status">{notice}</p>}
          <button className="auth-submit" type="submit" disabled={busy || !authConfiguration.ok}>{busy ? 'Please wait…' : 'Send reset link'} <span aria-hidden="true">→</span></button>
        </form>
      </> : !authConfiguration.ok ? <p className="auth-error" role="alert">{authConfiguration.message}</p>
        : !ready ? <p role="status">Checking your reset link…</p>
        : finished ? <>
          <p className="auth-notice" role="status">{notice}</p>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button className="auth-submit" type="button" disabled={busy} onClick={() => void returnToLogin()}>{busy ? 'Please wait…' : 'Sign out and sign in'} <span aria-hidden="true">→</span></button>
        </> : !canReset ? <p className="auth-error" role="alert">This reset link is invalid or expired. Request a new link.</p> : <>
          <p className="auth-intro">Choose a new password for {user.email ?? 'your account'}.</p>
          <form className="auth-form" onSubmit={event => void submit(event)}>
            <label htmlFor="recovery-password">New password<input id="recovery-password" required type="password" minLength={6} autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)}/></label>
            <label htmlFor="recovery-confirm">Confirm new password<input id="recovery-confirm" required type="password" minLength={6} autoComplete="new-password" value={confirmation} onChange={event => setConfirmation(event.target.value)}/></label>
            {error && <p className="auth-error" role="alert">{error}</p>}
            <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Please wait…' : 'Update password'} <span aria-hidden="true">→</span></button>
          </form>
        </>}
      <p className="auth-support"><Link to={mode === 'request' ? '/login' : '/forgot-password'}>{mode === 'request' ? 'Back to sign in' : 'Request a new reset link'}</Link></p>
      <p className="auth-disclaimer">Artifacts and Dream Coins are fictional. Dream Coins have no real-world monetary value.</p>
    </section></div>
  </div>;
}
