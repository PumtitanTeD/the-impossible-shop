import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { authConfiguration } from '../config/supabaseAuth';
import { useStaticAuth } from '../store/useStaticAuth';

export function StaticAuthPage({ mode }: { mode: 'login' | 'register' }) {
  const navigate = useNavigate();
  const location = useLocation();
  const user = useStaticAuth(state => state.user);
  const ready = useStaticAuth(state => state.ready);
  const busy = useStaticAuth(state => state.busy);
  const signUp = useStaticAuth(state => state.signUp);
  const signIn = useStaticAuth(state => state.signIn);
  const signOut = useStaticAuth(state => state.signOut);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(''); setNotice('');
    if (mode === 'register' && password !== confirmation) { setError('Passwords do not match.'); return; }
    const outcome = mode === 'register' ? await signUp(email.trim(), password) : await signIn(email.trim(), password);
    setPassword(''); setConfirmation('');
    if (!outcome.ok) { setError(outcome.message); return; }
    if (!outcome.signedIn) { setNotice(outcome.message); return; }
    const from = (location.state as { from?: unknown } | null)?.from;
    navigate(typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') ? from : '/', { replace: true });
  };

  const leave = async () => {
    setError('');
    const outcome = await signOut();
    if (!outcome.ok) setError(outcome.message);
    else setNotice(outcome.message);
  };

  return <div className="auth-page">
    <div className="auth-portal" aria-hidden="true"><div className="auth-portal-copy"><span>More than objects</span><p>A gateway to other realities.</p></div><div className="auth-portal-bottom">Rare curiosities. Impossible stories.</div></div>
    <div className="auth-panel-wrap"><section className="auth-panel" aria-labelledby="auth-title">
      <div className="auth-brand"><span className="auth-brand-mark" aria-hidden="true">✧</span><span>OVL111</span><h1 id="auth-title">The Impossible Shop</h1><p>Artifacts · Worlds · Possibilities</p></div>
      {!ready ? <p role="status">Checking your session…</p> : user ? <>
        <p className="auth-signed-in">Signed in as <strong>{user.email}</strong></p>
        {error && <p className="auth-error" role="alert">{error}</p>}
        {notice && <p className="auth-notice" role="status">{notice}</p>}
        <button className="auth-submit" type="button" disabled={busy} onClick={() => void leave()}>{busy ? 'Please wait…' : 'Sign out'}</button>
        <p className="auth-support"><Link to="/">Return to the shop</Link></p>
      </> : <>
        <nav className="auth-tabs" aria-label="Account access"><Link className={mode === 'login' ? 'is-active' : ''} aria-current={mode === 'login' ? 'page' : undefined} to="/login">Sign in</Link><Link className={mode === 'register' ? 'is-active' : ''} aria-current={mode === 'register' ? 'page' : undefined} to="/register">Create account</Link></nav>
        {!authConfiguration.ok && <p className="auth-error" role="alert">{authConfiguration.message}</p>}
        <form className="auth-form" onSubmit={event => void submit(event)}>
          <label htmlFor="static-auth-email">Email address<input id="static-auth-email" required type="email" maxLength={254} autoComplete="email" value={email} onChange={event => setEmail(event.target.value)}/></label>
          <div className="auth-form-field"><label htmlFor="static-auth-password">Password</label><div className="auth-password-field"><input id="static-auth-password" required type={showPassword ? 'text' : 'password'} minLength={mode === 'register' ? 6 : 1} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} value={password} onChange={event => setPassword(event.target.value)}/><button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)}>{showPassword ? 'Hide' : 'Show'}</button></div></div>
          {mode === 'login' && <p className="auth-forgot"><Link to="/forgot-password">Forgot password?</Link></p>}
          {mode === 'register' && <label htmlFor="static-auth-confirm">Confirm password<input id="static-auth-confirm" required type={showPassword ? 'text' : 'password'} minLength={6} autoComplete="new-password" value={confirmation} onChange={event => setConfirmation(event.target.value)}/></label>}
          {error && <p className="auth-error" role="alert">{error}</p>}
          {notice && <p className="auth-notice" role="status">{notice}</p>}
          <button className="auth-submit" type="submit" disabled={busy || !authConfiguration.ok}>{busy ? 'Please wait…' : mode === 'register' ? 'Create account' : 'Sign in'} <span aria-hidden="true">→</span></button>
        </form>
        <p className="auth-support">{mode === 'login' ? <>New to OVL111? <Link to="/register">Create your account</Link></> : <>Already have an account? <Link to="/login">Sign in</Link></>}</p>
        {mode === 'register' && <p className="auth-support">After registering, check your email if confirmation is enabled.</p>}
      </>}
      <p className="auth-disclaimer">Artifacts and Dream Coins are fictional. Dream Coins have no real-world monetary value.</p>
    </section></div>
  </div>;
}
