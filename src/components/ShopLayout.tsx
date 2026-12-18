import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useShop } from '../store/useShop';
import { useFeedback } from './Feedback';
import { HomeHeader } from './HomeHeader';
import { staticShowcase } from '../config/staticShowcase';
import { useStaticAuth } from '../store/useStaticAuth';
import { useAccountWishlist } from '../store/useAccountWishlist';

export function ShopLayout() {
  const data = useShop(state => state.data); const markets = useShop(state => state.markets);
  const identity = useShop(state => state.identity); const ready = useShop(state => state.ready);
  const loading = useShop(state => state.loading); const error = useShop(state => state.error);
  const hydrate = useShop(state => state.hydrate); const logout = useShop(state => state.logout);
  const staticUser = useStaticAuth(state => state.user); const initializeStaticAuth = useStaticAuth(state => state.initialize);
  const staticAuthReady = useStaticAuth(state => state.ready);
  const syncWishlist = useAccountWishlist(state => state.syncUser); const clearWishlist = useAccountWishlist(state => state.clearUser);
  const wishlistStatus = useAccountWishlist(state => state.status); const wishlistError = useAccountWishlist(state => state.error);
  const { result } = useFeedback(); const navigate = useNavigate(); const location = useLocation(); const [menu, setMenu] = useState(false);
  useEffect(() => { void hydrate(); }, [hydrate]);
  useEffect(() => staticShowcase ? initializeStaticAuth() : undefined, [initializeStaticAuth]);
  useEffect(() => {
    if (!staticShowcase || !staticAuthReady) return;
    if (staticUser) void syncWishlist(staticUser.id);
    else clearWishlist();
  }, [staticAuthReady, staticUser?.id, syncWishlist, clearWishlist]);
  useEffect(() => {
    const path = location.pathname;
    const label = path === '/' ? 'Home' : path.startsWith('/markets/') ? markets.find(market => path.endsWith('/' + market.id))?.name || 'Market' : path.startsWith('/products/') ? data.products.find(product => path.endsWith('/' + product.id))?.name || 'Artifact' : path.startsWith('/creators/') ? staticShowcase ? 'Creator' : data.users.find(user => path.endsWith('/' + user.id))?.name || 'Creator' : path.startsWith('/my-submissions/') ? 'My submission' : path.startsWith('/community/') ? 'Community idea' : ({ '/search': 'Search', '/wishlist': 'Wishlist', '/collection': 'Collection', '/submit': 'Submit artifact', '/my-submissions': 'My submissions', '/wallet': 'Wallet', '/trading': 'Trading & Resell', '/community': 'Community', '/creators': 'Creators', '/following': 'Following', '/creator/settings': 'Creator settings', '/admin': 'Admin dashboard', '/profile': 'Profile', '/account/settings': 'Account settings', '/login': 'Sign in', '/register': 'Register', '/forgot-password': 'Forgot password', '/reset-password': 'Reset password' } as Record<string, string>)[path] || 'Page not found';
    document.title = `${label} · The Impossible Shop`;
  }, [location.pathname, markets, data.products, data.users]);
  useEffect(() => {
    if (!ready || !location.hash) return;
    const frame = window.requestAnimationFrame(() => document.getElementById(location.hash.slice(1))?.scrollIntoView());
    return () => window.cancelAnimationFrame(frame);
  }, [location.pathname, location.hash, ready]);
  const current = data.users.find(user => user.id === identity?.id);
  const immersiveHeader = location.pathname === '/' || location.pathname === '/search' || location.pathname.startsWith('/markets/') || location.pathname.startsWith('/products/');
  const link = ({ isActive }: { isActive: boolean }) => isActive ? 'nav-link active' : 'nav-link';
  const signOut = async () => { if (await result(logout())) navigate('/'); };
  return <>
    {immersiveHeader && <HomeHeader market={location.pathname !== '/'}/>}
    <header className={immersiveHeader ? 'site-header home-legacy-header' : 'site-header'}><div className="header-inner"><Link to="/" className="brand" onClick={() => setMenu(false)}><span className="brand-star">✧</span><span>THE<br/>IMPOSSIBLE SHOP</span></Link><button className="menu-toggle" onClick={() => setMenu(value => !value)} aria-expanded={menu} aria-controls="main-nav">{menu ? 'Close' : 'Menu'}</button><nav id="main-nav" className={menu ? 'main-nav open' : 'main-nav'} aria-label="Main navigation" onClick={() => setMenu(false)}><NavLink className={link} to="/">Home</NavLink><NavLink className={link} to="/markets/fantasy">Markets</NavLink><NavLink className={link} to="/wishlist">Wishlist</NavLink><NavLink className={link} to="/collection">Collection</NavLink><NavLink className={link} to="/trading">Trading</NavLink><NavLink className={link} to="/community">Community</NavLink><NavLink className={link} to="/submit">Submit idea</NavLink><NavLink className={link} to="/wallet">Wallet</NavLink>{identity?.role === 'ADMIN' && <NavLink className={link} to="/admin">Admin</NavLink>}{staticShowcase ? <NavLink className={link} to={staticUser ? '/profile' : '/login'}>{staticUser ? 'Account' : 'Sign in'}</NavLink> : identity ? <NavLink className={link} to="/profile">Profile</NavLink> : <NavLink className={link} to="/login">Sign in</NavLink>}</nav>{staticShowcase ? <Link className="header-wallet" to={staticUser ? '/profile' : '/register'}>{staticUser ? 'Account' : 'Join'}</Link> : identity ? <Link className="header-wallet" to="/wallet"><span className="coin">✦</span>{(current?.balance ?? 0).toLocaleString()} <small>DC</small></Link> : <Link className="header-wallet" to="/register">Join</Link>}</div></header>
    {staticShowcase && <div className="static-preview-notice" role="note">Public catalog preview · Wallet, live prices and trading are currently unavailable.</div>}
    {staticShowcase && staticUser && wishlistStatus === 'error' && <div className="static-preview-notice" role="alert">{wishlistError} <Link to="/wishlist">Open Wishlist to retry</Link></div>}
    <main key={location.pathname} className="page-enter">{!ready || loading ? <div className="container inner-page" role="status">Loading the markets…</div> : error ? <div className="container inner-page" role="alert"><h1>Could not load the shop</h1><p>{error}</p><button className="button button-primary" onClick={() => void hydrate()}>Try again</button></div> : <Outlet/>}</main>
    <footer className={location.pathname === '/' ? 'site-footer site-footer--home' : 'site-footer'}><div className="container footer-grid"><div><strong>The Impossible Shop</strong><p>Artifacts from worlds that could have been.</p></div><div><p>This is a fictional marketplace. All items and Dream Coins are virtual and have no real-world monetary value.</p></div></div></footer>
    {identity && <details className="developer-panel"><summary><span className="dev-full">Account · {current?.name ?? identity.username}</span><span className="dev-small">Account</span></summary><div className="developer-content"><Link className="button button-quiet" to="/profile">Edit profile</Link><button className="button button-quiet" onClick={() => void signOut()}>Sign out</button><p>Purchases and Dream Coins are saved in the Backend database.</p></div></details>}
  </>;
}

