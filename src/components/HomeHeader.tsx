import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useShop } from '../store/useShop';
import { staticShowcase } from '../config/staticShowcase';
import { searchCatalog } from '../features/search/searchCatalog';
import { useStaticAuth } from '../store/useStaticAuth';

export function HomeHeader({ market = false }: { market?: boolean }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState(() => location.pathname === '/search' ? new URLSearchParams(location.search).get('q') ?? '' : '');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const identity = useShop(state => state.identity);
  const staticUser = useStaticAuth(state => state.user);
  const data = useShop(state => state.data);
  const markets = useShop(state => state.markets);
  const current = data.users.find(user => user.id === identity?.id);
  const ownSubmissions = data.submissions.filter(item => item.userId === identity?.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const matches = query.trim() ? searchCatalog(data.products, query).slice(0, 5) : [];
  const searchHref = query.trim() ? `/search?q=${encodeURIComponent(query.trim())}` : '/search';
  useEffect(() => {
    setQuery(location.pathname === '/search' ? new URLSearchParams(location.search).get('q') ?? '' : '');
    setShowSuggestions(false);
  }, [location.pathname, location.search]);
  const goToResults = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setShowSuggestions(false);
    navigate(searchHref);
  };
  const closeMenu = () => setMenuOpen(false);

  return <header className="site-header site-header--home">
    <div className="home-header-inner">
      <Link to="/" className="home-brand" aria-label="The Impossible Shop home" onClick={closeMenu}>
        <svg className="home-brand-mark" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="18" fill="none" stroke="currentColor" strokeWidth="1.4"/><circle cx="26" cy="26" r="23" fill="none" stroke="currentColor" strokeWidth=".65" opacity=".6"/><path d="M26 2v48M2 26h48M26 8l4.2 13.8L44 26l-13.8 4.2L26 44l-4.2-13.8L8 26l13.8-4.2z" fill="none" stroke="currentColor" strokeWidth="1.1"/><circle cx="26" cy="26" r="3" fill="currentColor"/></svg>
        <span>The Impossible Shop</span>
      </Link>
      <button className="home-menu-toggle" type="button" aria-expanded={menuOpen} aria-controls="home-navigation" onClick={() => setMenuOpen(value => !value)}>{menuOpen ? 'Close' : 'Menu'}</button>
      <nav id="home-navigation" className={`home-navigation${menuOpen ? ' is-open' : ''}`} aria-label="Home navigation">
        {market ? <Link to="/#worlds" onClick={closeMenu}>Explore</Link> : <a href="#worlds" onClick={closeMenu}>Explore</a>}
        <details className="home-market-menu"><summary>Markets <span aria-hidden="true">⌄</span></summary><div className="home-market-links">{markets.map(market => <Link key={market.id} to={`/markets/${market.id}`} onClick={closeMenu}>{market.name}</Link>)}</div></details>
        {staticShowcase && <Link to="/wishlist" onClick={closeMenu}>Wishlist</Link>}
        {staticShowcase ? <Link to="/community" onClick={closeMenu}>Community</Link> : market ? <Link to="/#community" onClick={closeMenu}>Creators</Link> : <a href="#community" onClick={closeMenu}>Creators</a>}
        {staticShowcase && <Link to="/submit" onClick={closeMenu}>Submit idea</Link>}
        {market ? <Link to="/#about" onClick={closeMenu}>About</Link> : <a href="#about" onClick={closeMenu}>About</a>}
      </nav>
      <form className="home-search" role="search" noValidate onSubmit={goToResults}>
        <label className="sr-only" htmlFor="home-search-input">Search creations</label><div className="home-search-field"><button type="submit" aria-label="View search results"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.7"/><path d="m16 16 5 5"/></svg></button><input id="home-search-input" type="search" value={query} onFocus={() => setShowSuggestions(true)} onChange={event => { setQuery(event.target.value); setShowSuggestions(true); }} onKeyDown={event => { if (event.key === 'Escape') setShowSuggestions(false); }} placeholder="Search for impossible ideas…" autoComplete="off"/></div>
        {showSuggestions && query.trim() && <div className="home-search-results" role="status">{matches.length ? matches.map(product => <Link key={product.id} to={`/products/${product.id}`} onClick={() => { setQuery(''); setShowSuggestions(false); }}><span>{product.name}</span><small>{markets.find(market => market.id === product.market)?.shortName ?? product.market}</small></Link>) : <p>No quick matches.</p>}<Link className="home-search-all" to={searchHref} onClick={() => setShowSuggestions(false)}>View all results <span aria-hidden="true">→</span></Link></div>}
      </form>
      <div className="home-header-account">
        <Link className="home-balance" to={staticShowcase ? '/wallet' : identity ? '/wallet' : '/login'} aria-label={staticShowcase ? 'Dream Coin wallet unavailable in preview' : identity ? `Wallet balance ${(current?.balance ?? 0).toLocaleString()} Dream Coins` : 'Sign in to see your Dream Coins'}><span className="home-coin" aria-hidden="true">✦</span><span><strong>{!staticShowcase && identity ? (current?.balance ?? 0).toLocaleString() : '—'}</strong><small>Dream Coins</small></span></Link>
        <details className="home-activity"><summary aria-label="Activity updates" title="Activity updates"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 8-3 9h18c0-1-3-2-3-9ZM10 21h4"/></svg></summary><div className="home-activity-panel"><strong>Activity</strong>{staticShowcase ? <p>Activity updates are unavailable in this preview.</p> : identity ? ownSubmissions.length ? <><p>Your recent ideas</p>{ownSubmissions.slice(0, 3).map(item => <Link key={item.id} to="/submit">{item.name} <small>{item.status}</small></Link>)}</> : <p>Your idea updates will appear here after you submit one.</p> : <p><Link to="/login">Sign in</Link> to see your idea updates.</p>}</div></details>
        <Link className="home-profile-link" to={(staticShowcase && staticUser) || identity ? '/profile' : '/login'} aria-label={staticShowcase && staticUser ? 'View account profile' : undefined}><span className="home-avatar" aria-hidden="true">{staticShowcase ? staticUser?.email?.slice(0, 1).toUpperCase() ?? '✧' : identity?.name.slice(0, 1).toUpperCase() ?? '✧'}</span><span className="home-profile-copy"><small>{staticShowcase ? staticUser ? 'Signed in as' : 'Welcome to' : identity ? 'Welcome back,' : 'Welcome to'}</small><strong>{staticShowcase ? staticUser?.email ?? 'The Shop' : identity?.name ?? 'The Shop'}</strong></span></Link>
      </div>
    </div>
  </header>;
}
