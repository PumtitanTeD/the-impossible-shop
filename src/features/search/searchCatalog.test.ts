import { expect, it } from 'vitest';
import { staticProducts } from '../../data/staticCatalog';
import { filterCatalog, searchCatalog, sortCatalog } from './searchCatalog';

it('searches all 20 catalog products across all four markets', () => {
  const results = searchCatalog(staticProducts, 'ovl-');
  expect(results).toHaveLength(20);
  expect(new Set(results.map(product => product.market))).toEqual(new Set(['fantasy', 'historical', 'space', 'future']));
});

it('supports direct-link queries by product ID, name and market without case sensitivity', () => {
  expect(searchCatalog(staticProducts, '  OVL-020  ').map(product => product.id)).toEqual(['OVL-020']);
  expect(searchCatalog(staticProducts, 'moonwell').map(product => product.id)).toEqual(['OVL-001']);
  expect(searchCatalog(staticProducts, 'SPACE')).toHaveLength(5);
});

it('shows all products for an empty search and no products for an unmatched search', () => {
  expect(searchCatalog(staticProducts, '   ')).toHaveLength(20);
  expect(searchCatalog(staticProducts, 'no-such-artifact-111')).toEqual([]);
});

it('combines a trimmed case-insensitive description search with real market and rarity fields', () => {
  expect(filterCatalog(staticProducts, { query: '  DRAGON  ', market: 'fantasy', rarity: 'Legendary', sort: 'default' }).map(item => item.id)).toEqual(['OVL-002']);
  expect(filterCatalog(staticProducts, { query: 'dragon', market: 'space', rarity: 'all', sort: 'default' })).toEqual([]);
  expect(filterCatalog(staticProducts, { query: '', market: 'historical', rarity: 'all', sort: 'default' })).toHaveLength(5);
});

it('sorts names both ways without changing source catalog order', () => {
  const original = staticProducts.map(item => item.id);
  const ascending = sortCatalog(staticProducts, 'name-asc').map(item => item.name);
  expect(ascending).toEqual([...ascending].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })));
  expect(sortCatalog(staticProducts, 'name-desc').map(item => item.name)).toEqual([...ascending].reverse());
  expect(sortCatalog(staticProducts, 'default')).toBe(staticProducts);
  expect(staticProducts.map(item => item.id)).toEqual(original);
});
