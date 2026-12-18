import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState';
import { ProductCard } from '../components/ProductCard';
import { filterCatalog, searchCatalog, type CatalogFilters, type CatalogSort } from '../features/search/searchCatalog';
import { useShop } from '../store/useShop';
import { marketOrder } from '../data/marketPresentation';
import { staticShowcase } from '../config/staticShowcase';
import type { MarketId, Rarity } from '../types';

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const query = params.get('q')?.trim() ?? '';
  const products = useShop(state => state.data.products);
  const markets = useShop(state => state.markets);
  const [draftQuery, setDraftQuery] = useState(query);
  useEffect(() => setDraftQuery(query), [query]);
  const marketValue = params.get('market');
  const rarityValue = params.get('rarity');
  const sortValue = params.get('sort');
  const availableRarities = [...new Set(products.map(product => product.rarity))];
  const filters: CatalogFilters = {
    query,
    market: marketOrder.includes(marketValue as MarketId) ? marketValue as MarketId : 'all',
    rarity: availableRarities.includes(rarityValue as Rarity) ? rarityValue as Rarity : 'all',
    sort: sortValue === 'name-asc' || sortValue === 'name-desc' ? sortValue : 'default',
  };
  const results = staticShowcase ? filterCatalog(products, filters) : searchCatalog(products, query);
  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value && value !== 'all' && value !== 'default') next.set(key, value);
    else next.delete(key);
    setParams(next);
  };
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); update('q', draftQuery.trim()); };
  const hasFilters = Boolean(query || filters.market !== 'all' || filters.rarity !== 'all' || filters.sort !== 'default');

  return <div className="container inner-page">
    <div className="page-title"><span className="overline">Four worlds, one catalog</span><h1>Search all artifacts</h1><p>{query ? `${results.length} ${results.length === 1 ? 'result' : 'results'} for “${query}”.` : `Explore all ${products.length} artifacts, or search by name, Product ID, story or market.`}</p></div>
    {staticShowcase && <>
      <nav className="catalog-market-links" aria-label="Browse markets"><Link to="/search" aria-current={filters.market === 'all' ? 'page' : undefined}>All artifacts</Link>{marketOrder.map(id => { const market = markets.find(item => item.id === id); return market && <Link key={id} to={`/markets/${id}`}>{market.shortName}</Link>; })}</nav>
      <div className="catalog-controls"><form role="search" onSubmit={submit}><label htmlFor="catalog-query">Search products</label><div className="catalog-query-field"><input id="catalog-query" type="search" value={draftQuery} onChange={event => setDraftQuery(event.target.value)} placeholder="Name, story or Product ID"/><button className="button button-primary" type="submit">Search</button></div></form>
        <label htmlFor="catalog-market">Market<select id="catalog-market" value={filters.market} onChange={event => update('market', event.target.value)}><option value="all">All markets</option>{marketOrder.map(id => { const market = markets.find(item => item.id === id); return market && <option key={id} value={id}>{market.name}</option>; })}</select></label>
        <label htmlFor="catalog-rarity">Rarity<select id="catalog-rarity" value={filters.rarity} onChange={event => update('rarity', event.target.value)}><option value="all">All rarities</option>{availableRarities.map(value => <option key={value} value={value}>{value}</option>)}</select></label>
        <label htmlFor="catalog-sort">Sort<select id="catalog-sort" value={filters.sort} onChange={event => update('sort', event.target.value as CatalogSort)}><option value="default">Default order</option><option value="name-asc">Name A–Z</option><option value="name-desc">Name Z–A</option></select></label>
      </div>
      <div className="catalog-filter-footer"><span role="status">{results.length} {results.length === 1 ? 'artifact' : 'artifacts'} found</span><div>{query && <button type="button" onClick={() => { setDraftQuery(''); update('q', ''); }}>Clear search</button>}{hasFilters && <button type="button" onClick={() => { setDraftQuery(''); setParams({}); }}>Reset filters</button>}</div></div>
    </>}
    {results.length ? <div className={`product-grid${staticShowcase ? ' catalog-results' : ''}`} aria-label="Search results">{results.map(product => <ProductCard key={product.id} product={product}/>)}</div>
      : <EmptyState title="No artifacts found" text="Try another name, Product ID or market in the search field above." href="/search" action="Show all artifacts"/>}
  </div>;
}
