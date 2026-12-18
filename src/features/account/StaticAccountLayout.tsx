import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useStaticAuth } from '../../store/useStaticAuth';
import { avatarInitials, displayNameFor } from './staticAccount';

export function StaticAccountLayout() {
  const user = useStaticAuth(state => state.user);
  const ready = useStaticAuth(state => state.ready);
  const busy = useStaticAuth(state => state.busy);
  const signOut = useStaticAuth(state => state.signOut);
  const [menuOpen, setMenuOpen] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  if (!ready) return <div className="container inner-page" role="status">Checking your session…</div>;
  if (!user) return <Outlet/>;

  const name = displayNameFor(user);
  const leave = async () => {
    setError('');
    const outcome = await signOut();
    if (outcome.ok) navigate('/profile', { replace: true });
    else setError(outcome.message);
  };

  return <div className="account-shell container v3-account-shell">
    <aside className="account-sidebar" aria-label="Account navigation">
      <div className="account-sidebar-identity"><span className="account-avatar" role="img" aria-label={`Avatar for ${name}`}><span aria-hidden="true">{avatarInitials(name)}</span></span><div><strong>{name}</strong><span>{user.email || 'Email unavailable'}</span></div></div>
      <button type="button" className="account-menu-toggle" aria-expanded={menuOpen} aria-controls="v3-account-menu" onClick={() => setMenuOpen(value => !value)}>{menuOpen ? 'Close account menu' : 'Account menu'} <span aria-hidden="true">{menuOpen ? '−' : '+'}</span></button>
      <nav id="v3-account-menu" className={menuOpen ? 'account-menu is-open' : 'account-menu'} aria-label="Your account">
        <NavLink end to="/profile" onClick={() => setMenuOpen(false)}>Profile</NavLink>
        <Link to="/wishlist" onClick={() => setMenuOpen(false)}>Wishlist</Link>
        <NavLink to="/my-submissions" onClick={() => setMenuOpen(false)}>My submissions</NavLink>
        <NavLink to="/creator/settings" onClick={() => setMenuOpen(false)}>Creator profile</NavLink>
        <NavLink to="/following" onClick={() => setMenuOpen(false)}>Following</NavLink>
        <NavLink end to="/account/settings" onClick={() => setMenuOpen(false)}>Account settings</NavLink>
        <button type="button" disabled={busy} onClick={() => void leave()}>{busy ? 'Signing out…' : 'Sign out'}</button>
      </nav>
      {error && <p className="account-error" role="alert">{error}</p>}
    </aside>
    <div className="account-main"><Outlet/></div>
  </div>;
}
