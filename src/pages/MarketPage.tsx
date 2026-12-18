import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ProductCard } from '../components/ProductCard';
import { EmptyState } from '../components/EmptyState';
import { marketOrder, marketPresentation, matchesMarketTheme } from '../data/marketPresentation';
import { useShop } from '../store/useShop';
import type { Product } from '../types';
import { staticShowcase } from '../config/staticShowcase';
import { sortCatalog, type CatalogSort } from '../features/search/searchCatalog';

export function MarketPage() {
  const { marketId } = useParams();
  const markets = useShop(state => state.markets);
  const market = markets.find(item => item.id === marketId);
  const allProducts = useShop(state => state.data.products);
  const users = useShop(state => state.data.users);
  const searchProducts = useShop(state => state.searchProducts);
  const catalogRevision = useShop(state => state.catalogRevision);
  const [query, setQuery] = useState('');
  const [rarity, setRarity] = useState('all');
  const [sale, setSale] = useState(false);
  const [sort, setSort] = useState('featured');
  const [theme, setTheme] = useState('all');
  const [expanded, setExpanded] = useState(false);
  const [retry, setRetry] = useState(0);
  const [visible, setVisible] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!marketId) return;
    let active = true;
    setLoading(true);
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ marketId, sort: sort === 'price-low' ? 'price_asc' : sort === 'price-high' ? 'price_desc' : sort === 'popular' ? 'likes' : 'newest' });
      if (query.trim()) params.set('q', query.trim());
      if (rarity !== 'all') params.set('rarity', rarity);
      if (sale && !staticShowcase) params.set('listed', 'true');
      searchProducts(params)
        .then(found => { if (active) { setVisible(found.products); setError(''); } })
        .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : 'Could not load creations.'); })
        .finally(() => { if (active) setLoading(false); });
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [marketId, query, rarity, sale, sort, retry, searchProducts, catalogRevision]);

  if (!market) return <EmptyState title="World not found" text="This doorway does not exist."/>;

  const presentation = marketPresentation[market.id];
  const marketProducts = allProducts.filter(product => product.market === market.id);
  const story = marketProducts[0];
  const creator = users.find(user => user.id === story?.creatorId);
  const recommendations = marketProducts.filter(product => product.id !== story?.id).sort((a, b) => b.likes.length - a.likes.length).slice(0, 3);
  const selectedTheme = presentation.themes.find(item => item.label === theme);
  const filtered = selectedTheme ? visible.filter(product => matchesMarketTheme(product, selectedTheme)) : visible;
  const sorted = staticShowcase ? sortCatalog(filtered, sort === 'name-asc' || sort === 'name-desc' ? sort as CatalogSort : 'default') : filtered;
  const shown = expanded ? sorted : sorted.slice(0, 6);
  const otherMarkets = marketOrder.filter(id => id !== market.id).map(id => markets.find(item => item.id === id)).filter((item): item is NonNullable<typeof item> => Boolean(item));
  const activeFilters = Boolean(query.trim() || rarity !== 'all' || sale || theme !== 'all' || staticShowcase && sort !== 'featured');
  const clearFilters = () => { setQuery(''); setRarity('all'); setSale(false); setTheme('all'); setSort('featured'); setExpanded(false); };

  return <div className={`market-page market-page--${market.id} tone-${market.id}${staticShowcase ? ' market-page--static' : ''}`}>
    <section className="market-world-hero" aria-labelledby="market-title">
      <div className="market-world-hero-art" aria-hidden="true"/>
      <div className="container market-world-hero-inner">
        <nav className="market-world-breadcrumb" aria-label="Breadcrumb"><Link to="/">Home</Link><span aria-hidden="true">›</span><Link to="/#worlds">Markets</Link><span aria-hidden="true">›</span><span aria-current="page">{market.name}</span></nav>
        <div className="market-world-heading"><span className="market-world-kicker"><span aria-hidden="true">{market.symbol}</span>{market.name}</span><h1 id="market-title">{presentation.headline}</h1><p>{presentation.lead}</p><a className="market-world-primary" href="#market-results">Explore collections <span aria-hidden="true">→</span></a></div>
        <aside className="market-curator" aria-label="Market guide"><span className="market-curator-label">From the shop's curators</span><p>{presentation.guideNote}</p>{creator && <div className="market-curator-maker"><span className="market-curator-avatar" aria-hidden="true">{creator.name.charAt(0)}</span><div><strong>{creator.name}</strong><small>Featured creator</small></div></div>}{creator && <Link to={`/creators/${creator.id}`}>View creations <span aria-hidden="true">→</span></Link>}</aside>
      </div>
    </section>

    <div className="container market-world-body">
      <nav className="market-world-strip" aria-label="Choose a market">{marketOrder.map(id => markets.find(item => item.id === id)).filter((item): item is NonNullable<typeof item> => Boolean(item)).map(item => <Link key={item.id} to={`/markets/${item.id}`} className={`market-world-strip-link market-world-strip-link--${item.id}${item.id === market.id ? ' is-active' : ''}`} aria-current={item.id === market.id ? 'page' : undefined}><span className="market-world-strip-icon" aria-hidden="true">{item.symbol}</span><span><strong>{item.name}</strong><small>{item.tagline}</small></span></Link>)}</nav>

      <section className="market-tools" aria-label="Browse creations">
        <div className="market-theme-chips" role="group" aria-label="Curated themes"><button type="button" className={theme === 'all' ? 'is-active' : ''} aria-pressed={theme === 'all'} onClick={() => { setTheme('all'); setExpanded(false); }}>All creations</button>{presentation.themes.map(item => <button key={item.label} type="button" className={theme === item.label ? 'is-active' : ''} aria-pressed={theme === item.label} onClick={() => { setTheme(item.label); setExpanded(false); }}>{item.label}</button>)}</div>
        <div className={`market-tool-actions${staticShowcase ? ' market-tool-actions--static' : ''}`}>{staticShowcase && <Link className="market-all-artifacts" to="/search">All artifacts <span aria-hidden="true">→</span></Link>}<details className="market-filter-menu"><summary>Filter{activeFilters ? ' · active' : ''} <span aria-hidden="true">⌄</span></summary><div className="market-filter-panel"><label htmlFor="market-search">Search this market<input id="market-search" type="search" value={query} onChange={event => { setQuery(event.target.value); setExpanded(false); }} placeholder="Name or story"/></label><label htmlFor="market-rarity">Rarity<select id="market-rarity" value={rarity} onChange={event => { setRarity(event.target.value); setExpanded(false); }}><option value="all">All rarities</option><option>Uncommon</option><option>Rare</option><option>Legendary</option><option>Mythic</option></select></label>{!staticShowcase && <label className="market-sale-check"><input type="checkbox" checked={sale} onChange={event => { setSale(event.target.checked); setExpanded(false); }}/> For sale only</label>}<button type="button" className="market-clear" onClick={clearFilters} disabled={!activeFilters}>Clear filters</button></div></details><label className="market-sort" htmlFor="market-sort"><span>Sort</span><select id="market-sort" value={sort} onChange={event => { setSort(event.target.value); setExpanded(false); }}>{staticShowcase ? <><option value="featured">Default order</option><option value="name-asc">Name A–Z</option><option value="name-desc">Name Z–A</option></> : <><option value="featured">Newest</option><option value="popular">Most liked</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option></>}</select></label></div>
      </section>

      <div className="market-editorial-grid">
        <section className="market-story" aria-labelledby="market-story-title"><div className="market-story-art" aria-hidden="true"/><span className="market-story-label">Featured story</span>{story ? <div className="market-story-copy"><h2 id="market-story-title">{story.name}</h2><p>{story.description}</p><Link to={`/products/${story.id}`}>Explore the story <span aria-hidden="true">→</span></Link></div> : <div className="market-story-copy"><h2 id="market-story-title">Stories are coming</h2><p>New creations will appear here when they are added to this market.</p></div>}</section>
        <section id="market-results" className="market-creations" aria-labelledby="market-creations-title"><div className="market-panel-heading"><div><h2 id="market-creations-title">Featured Creations</h2><p>{loading ? 'Finding creations…' : `${filtered.length} ${filtered.length === 1 ? 'creation' : 'creations'} in this view`}</p></div>{filtered.length > 6 && <button type="button" onClick={() => setExpanded(value => !value)}>{expanded ? 'Show fewer' : 'View all'} <span aria-hidden="true">→</span></button>}</div>{loading ? <div className="market-results-state" role="status">Loading creations…</div> : error ? <div className="market-results-state" role="alert"><p>{error}</p><button type="button" onClick={() => setRetry(value => value + 1)}>Try again</button></div> : shown.length ? <div className="market-creation-grid">{shown.map(product => <ProductCard key={product.id} product={product}/>)}</div> : <div className="market-results-state"><p>No creations match these filters.</p><button type="button" onClick={clearFilters}>Clear filters</button></div>}</section>
        <section className="market-recommendations" aria-labelledby="market-recommendations-title"><div className="market-panel-heading"><div><h2 id="market-recommendations-title">{staticShowcase ? 'More Creations' : 'Collector Recommendations'}</h2><p>More from {market.shortName}</p></div></div>{recommendations.length ? <div className="market-recommendation-list">{recommendations.map(product => <Link key={product.id} to={`/products/${product.id}`} className="market-recommendation"><img src={product.image} alt="" loading="lazy"/><span><strong>{product.name}</strong><small>{staticShowcase ? 'Explore story' : product.listed ? `${product.price.toLocaleString()} DC` : 'Not for sale'}</small></span><span aria-hidden="true">→</span></Link>)}</div> : <p className="market-recommendation-empty">More creations will appear here soon.</p>}</section>
      </div>

      <section className="market-collection-banner" aria-labelledby="market-collection-title"><span className="market-collection-symbol" aria-hidden="true">{market.symbol}</span><div><h2 id="market-collection-title">{presentation.collectionTitle}</h2><p>{presentation.collectionLead}</p><a href="#market-results">Browse this collection <span aria-hidden="true">→</span></a></div></section>
      <section className="market-other" aria-labelledby="market-other-title"><div className="market-panel-heading"><div><h2 id="market-other-title">Explore Other Markets</h2><p>Four worlds. One impossible marketplace.</p></div></div><div className="market-other-grid">{otherMarkets.map(item => <Link key={item.id} className={`market-other-link market-other-link--${item.id}`} to={`/markets/${item.id}`}><span aria-hidden="true">{item.symbol}</span><strong>{item.name}</strong><small>{item.tagline}</small><span aria-hidden="true">→</span></Link>)}</div></section>
    </div>
  </div>;
}
