import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { User } from '@supabase/supabase-js';
import { authConfiguration } from '../config/supabaseAuth';
import { avatarInitials, displayNameFor, validateDisplayName } from '../features/account/staticAccount';
import { useStaticAuth } from '../store/useStaticAuth';

function MemberProfile({ user }: { user: User }) {
  const busy = useStaticAuth(state => state.busy);
  const saveDisplayName = useStaticAuth(state => state.saveDisplayName);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(() => displayNameFor(user));
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const shownName = displayNameFor(user);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(''); setNotice('');
    const validation = validateDisplayName(name);
    if (validation) { setError(validation); return; }
    const outcome = await saveDisplayName(name);
    if (!outcome.ok) { setError(outcome.message); return; }
    setNotice(outcome.message);
    setEditing(false);
  };
  const cancel = () => { setName(shownName); setError(''); setEditing(false); };

  return <div className="account-page v3-account-page">
    <div className="account-breadcrumb">Account <span aria-hidden="true">/</span> Profile</div>
    <div className="v3-account-heading"><span className="account-avatar account-avatar--large" role="img" aria-label={`Avatar for ${shownName}`}><span aria-hidden="true">{avatarInitials(shownName)}</span></span><div><span className="account-eyebrow">Your account</span><h1>{shownName}</h1><p>{user.email || 'Email unavailable'}</p></div></div>
    {notice && <p className="auth-notice" role="status">{notice}</p>}
    <section className="account-panel v3-account-section" aria-labelledby="profile-info-title">
      <div className="v3-account-section-head"><h2 id="profile-info-title">Profile information</h2><button type="button" className="account-outline-button" onClick={() => { setError(''); setNotice(''); setEditing(value => !value); }} aria-expanded={editing}>{editing ? 'Close editor' : 'Edit profile'}</button></div>
      {editing ? <form className="v3-account-form" onSubmit={event => void save(event)}>
        <label htmlFor="v3-profile-name">Display name<input id="v3-profile-name" required minLength={2} maxLength={80} autoComplete="nickname" value={name} onChange={event => setName(event.target.value)}/></label>
        <label htmlFor="v3-profile-email">Email address<input id="v3-profile-email" type="email" value={user.email || ''} readOnly/></label>
        {error && <p className="account-error" role="alert">{error}</p>}
        <div className="v3-account-actions"><button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button><button className="button button-quiet" type="button" disabled={busy} onClick={cancel}>Cancel</button></div>
      </form> : <dl className="v3-account-details"><div><dt>Display name</dt><dd>{shownName}</dd></div><div><dt>Email</dt><dd>{user.email || 'Unavailable'}</dd></div><div><dt>Email verification</dt><dd>{user.email_confirmed_at ? 'Verified' : 'Not verified'}</dd></div></dl>}
    </section>
    <div className="v3-account-links"><Link className="account-panel" to="/wishlist"><strong>Wishlist</strong><span>View your saved artifacts →</span></Link><Link className="account-panel" to="/account/settings"><strong>Account settings</strong><span>Review account information and security →</span></Link></div>
  </div>;
}

export function StaticProfilePage() {
  const user = useStaticAuth(state => state.user);
  const ready = useStaticAuth(state => state.ready);
  if (!ready) return <div className="container inner-page" role="status">Checking your session…</div>;
  if (!authConfiguration.ok) return <div className="container inner-page"><p className="account-error" role="alert">{authConfiguration.message}</p></div>;
  if (!user) return <div className="container inner-page v3-account-guest"><section className="account-panel"><span className="account-eyebrow">Your account</span><h1>Sign in to view your profile</h1><p>Your account details will appear here after you sign in.</p><div className="v3-account-actions"><Link className="button button-primary" to="/login">Sign in</Link><Link className="button button-quiet" to="/register">Sign up</Link></div></section></div>;
  return <MemberProfile key={user.id} user={user}/>;
}
