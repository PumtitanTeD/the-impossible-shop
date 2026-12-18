import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api';
import { useShop } from '../store/useShop';

export function AuthActionPage({ mode }: { mode: 'verify' | 'forgot' | 'reset' }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const refreshIdentity = useShop(state => state.hydrate);
  const title = mode === 'verify' ? 'Verify your email' : mode === 'forgot' ? 'Reset your password' : 'Choose a new password';
  const token = new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '';
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setMessage('');
    try {
      if (mode === 'verify') { await api('/api/v1/auth/verify-email', { method: 'POST', body: { token }, anonymous: true }); await refreshIdentity(); setMessage('Email verified. Your initial Dream Coins are now available.'); }
      else if (mode === 'forgot') { await api('/api/v1/auth/forgot-password', { method: 'POST', body: { email }, anonymous: true }); setMessage('If the account exists, reset instructions have been sent.'); }
      else { await api('/api/v1/auth/reset-password', { method: 'POST', body: { token, newPassword: password }, anonymous: true }); setMessage('Password updated. Please sign in.'); }
      window.history.replaceState(null, '', window.location.pathname);
    } catch (cause) { setMessage(cause instanceof Error ? cause.message : 'The request could not be completed.'); }
    finally { setBusy(false); }
  };
  return <div className="auth-page"><div className="auth-panel-wrap"><section className="auth-panel" aria-labelledby="auth-action-title"><div className="auth-brand"><span className="auth-brand-mark" aria-hidden="true">✧</span><h1 id="auth-action-title">{title}</h1></div><form className="auth-form" onSubmit={submit}>{mode === 'forgot' && <label htmlFor="recovery-email">Email address<input id="recovery-email" type="email" required value={email} onChange={event => setEmail(event.target.value)}/></label>}{mode === 'reset' && <label htmlFor="recovery-password">New password<input id="recovery-password" type="password" required minLength={12} maxLength={128} value={password} onChange={event => setPassword(event.target.value)}/></label>}{mode !== 'forgot' && !token && <p role="alert">This link is missing its token. Request a new link.</p>}{message && <p role="status">{message}</p>}<button className="auth-submit" disabled={busy || (mode !== 'forgot' && !token)}>{busy ? 'Please wait…' : mode === 'verify' ? 'Verify email' : mode === 'forgot' ? 'Send reset link' : 'Set new password'}</button></form><p className="auth-support"><Link to="/login">Back to sign in</Link></p></section></div></div>;
}
