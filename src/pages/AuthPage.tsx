import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useShop } from '../store/useShop';
import { useFeedback } from '../components/Feedback';

export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { result } = useFeedback();
  const login = useShop(state => state.login);
  const register = useShop(state => state.register);
  const busy = useShop(state => state.busy);
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [formError, setFormError] = useState('');
  useEffect(() => { setPassword(''); setConfirmation(''); setFormError(''); setPasswordVisible(false); }, [mode]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError('');
    if (mode === 'register' && password !== confirmation) { setFormError('Passwords do not match.'); return; }
    if (mode === 'register' && (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password))) { setFormError('Use at least one letter and one number in your password.'); return; }
    const outcome = mode === 'login'
      ? await login(identifier.trim(), password)
      : await register({ username: username.trim(), email: email.trim(), displayName: displayName.trim(), password });
    if (await result(outcome)) {
      setPassword('');
      setConfirmation('');
      const from = (location.state as { from?: unknown } | null)?.from;
      navigate(typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') ? from : '/collection', { replace: true });
    } else setFormError(outcome.message);
  };

  return <div className="auth-page">
    <div className="auth-portal" aria-hidden="true"><div className="auth-portal-copy"><span>More than objects</span><p>A gateway to other realities.</p></div><div className="auth-portal-bottom">Rare curiosities. Impossible stories.</div></div>
    <div className="auth-panel-wrap"><section className="auth-panel" aria-labelledby="auth-title">
      <div className="auth-brand"><span className="auth-brand-mark" aria-hidden="true">✧</span><span>OVL111</span><h1 id="auth-title">The Impossible Shop</h1><p>Artifacts · Worlds · Possibilities</p></div>
      <nav className="auth-tabs" aria-label="Account access"><Link className={mode === 'login' ? 'is-active' : ''} aria-current={mode === 'login' ? 'page' : undefined} to="/login">Sign in</Link><Link className={mode === 'register' ? 'is-active' : ''} aria-current={mode === 'register' ? 'page' : undefined} to="/register">Create account</Link></nav>
      <form className="auth-form" onSubmit={submit}>
        {mode === 'register' && <>
          <label htmlFor="auth-username">Username<input id="auth-username" required minLength={3} maxLength={30} pattern="[a-z][a-z0-9_]{2,29}" autoComplete="username" value={username} onChange={event => setUsername(event.target.value.toLowerCase())}/></label>
          <label htmlFor="auth-display-name">Display name<input id="auth-display-name" required minLength={2} maxLength={80} autoComplete="nickname" value={displayName} onChange={event => setDisplayName(event.target.value)}/></label>
          <label htmlFor="auth-email">Email address<input id="auth-email" required type="email" maxLength={254} autoComplete="email" value={email} onChange={event => setEmail(event.target.value)}/></label>
        </>}
        {mode === 'login' && <label htmlFor="auth-identifier">Email or username<input id="auth-identifier" required minLength={3} maxLength={254} autoComplete="username" value={identifier} onChange={event => setIdentifier(event.target.value)}/></label>}
        <div className="auth-form-field"><label htmlFor="auth-password">Password</label><div className="auth-password-field"><input id="auth-password" required type={passwordVisible ? 'text' : 'password'} minLength={mode === 'register' ? 12 : 1} maxLength={128} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={event => setPassword(event.target.value)} aria-describedby={mode === 'register' ? 'auth-password-hint' : undefined}/><button type="button" aria-label={passwordVisible ? 'Hide password' : 'Show password'} aria-pressed={passwordVisible} onClick={() => setPasswordVisible(value => !value)}>{passwordVisible ? 'Hide' : 'Show'}</button></div>{mode === 'register' && <small id="auth-password-hint">At least 12 characters, including a letter and a number.</small>}</div>
        {mode === 'register' && <label htmlFor="auth-confirm">Confirm password<input id="auth-confirm" required type={passwordVisible ? 'text' : 'password'} minLength={12} maxLength={128} autoComplete="new-password" value={confirmation} onChange={event => setConfirmation(event.target.value)}/></label>}
        {formError && <p className="auth-error" role="alert">{formError}</p>}
        <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'} <span aria-hidden="true">→</span></button>
      </form>
      <p className="auth-support">{mode === 'login' ? <>New to OVL111? <Link to="/register">Create your account</Link> · <Link to="/forgot-password">Forgot password?</Link></> : <>Already have an account? <Link to="/login">Sign in</Link></>}</p>
      {mode === 'register' && <p className="auth-support">Verify your email to receive your initial Dream Coins and to trade artifacts.</p>}
      <p className="auth-disclaimer">Artifacts and Dream Coins are fictional. Dream Coins have no real-world monetary value.</p>
    </section></div>
  </div>;
}
