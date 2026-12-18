import { NavLink, Outlet } from 'react-router-dom';
import { useShop } from '../../store/useShop';

export function Phase5Layout() {
  const identity = useShop(state => state.identity);
  return <div className="container phase5-shell">
    <aside className="phase5-sidebar" aria-label="Trading and community navigation">
      <span className="overline">The Impossible Shop</span>
      <h2>Account</h2>
      <nav aria-label="Phase 5">
        <NavLink to="/profile">Profile</NavLink>
        <NavLink to="/wallet">Wallet</NavLink>
        <NavLink to="/trading">Trading &amp; Resell</NavLink>
        <NavLink to="/submit">Submissions</NavLink>
        <NavLink to="/community">Community</NavLink>
      </nav>
      {identity && <p className="phase5-sidebar-note">Dream Coin is fictional shop credit with no cash value.</p>}
    </aside>
    <div className="phase5-main"><Outlet/></div>
  </div>;
}
