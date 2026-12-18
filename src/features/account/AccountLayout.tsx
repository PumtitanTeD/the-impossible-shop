import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useFeedback } from '../../components/Feedback';
import { useShop } from '../../store/useShop';
import { AccountAvatar } from './AccountAvatar';

export function AccountLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const identity = useShop(state => state.identity);
  const profile = useShop(state => state.profile);
  const busy = useShop(state => state.busy);
  const logout = useShop(state => state.logout);
  const { result } = useFeedback();
  const navigate = useNavigate();
  const displayName = profile?.profile?.displayName || profile?.name || identity?.name || 'Collector';
  const signOut = async () => { if (await result(logout())) navigate('/'); };

  return <div className="account-shell container">
    <aside className="account-sidebar" aria-label="Account navigation">
      <div className="account-sidebar-identity"><AccountAvatar name={displayName} url={profile?.profile?.avatarUrl}/><div><strong>{displayName}</strong><span>@{identity?.username}</span></div></div>
      <button type="button" className="account-menu-toggle" aria-expanded={menuOpen} aria-controls="account-menu" onClick={() => setMenuOpen(value => !value)}>{menuOpen ? 'Close account menu' : 'Account menu'} <span aria-hidden="true">{menuOpen ? '−' : '+'}</span></button>
      <nav id="account-menu" className={menuOpen ? 'account-menu is-open' : 'account-menu'} aria-label="Your account">
        <NavLink end to="/profile" onClick={() => setMenuOpen(false)}>Profile</NavLink>
        <NavLink end to="/collection" onClick={() => setMenuOpen(false)}>My collection</NavLink>
        <NavLink end to="/wishlist" onClick={() => setMenuOpen(false)}>Wishlist</NavLink>
        <Link to="/wallet" onClick={() => setMenuOpen(false)}>Dream Coin wallet</Link>
        <Link to="/profile?edit=1" onClick={() => setMenuOpen(false)}>Account settings</Link>
        <button type="button" disabled={busy} onClick={() => void signOut()}>Sign out</button>
      </nav>
      <div className="account-sidebar-promo"><span>More worlds await</span><p>Discover your next impossible artifact.</p><Link to="/markets/fantasy">Explore markets <span aria-hidden="true">→</span></Link></div>
    </aside>
    <div className="account-main"><Outlet/></div>
  </div>;
}
