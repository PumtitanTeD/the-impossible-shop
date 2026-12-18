import { describe, expect, it } from 'vitest';
import productsJson from '../../data/products.json';
import type { Product } from '../../types';
import { filterAccountProducts } from './accountCatalog';

const products = productsJson as Product[];
const defaults = { query: '', market: 'all', rarity: 'all', listing: 'all', sort: 'name' } as const;

describe('account gallery filters', () => {
  it('searches real product names and IDs without changing the source list', () => {
    const originalIds = products.map(product => product.id);
    expect(filterAccountProducts(products, { ...defaults, query: 'OVL-001' }).map(product => product.id)).toEqual(['OVL-001']);
    expect(filterAccountProducts(products, { ...defaults, query: 'moonwell' }).map(product => product.id)).toEqual(['OVL-001']);
    expect(products.map(product => product.id)).toEqual(originalIds);
  });

  it('combines market, rarity and listing status from product data', () => {
    const matched = filterAccountProducts(products, { ...defaults, market: 'fantasy', rarity: 'Mythic', listing: 'listed' });
    expect(matched.length).toBeGreaterThan(0);
    expect(matched.every(product => product.market === 'fantasy' && product.rarity === 'Mythic' && product.listed)).toBe(true);
    expect(filterAccountProducts(products, { ...defaults, listing: 'unlisted' }).every(product => !product.listed)).toBe(true);
  });

  it('keeps unlisted products after priced listings and supports rarity order', () => {
    const byPrice = filterAccountProducts(products, { ...defaults, sort: 'price' });
    const firstUnlisted = byPrice.findIndex(product => !product.listed);
    expect(byPrice.slice(0, firstUnlisted).every(product => product.listed)).toBe(true);
    expect(byPrice.slice(firstUnlisted).every(product => !product.listed)).toBe(true);
    const byRarity = filterAccountProducts(products, { ...defaults, sort: 'rarity' });
    expect(byRarity[0].rarity).toBe('Mythic');
    expect(byRarity.at(-1)?.rarity).toBe('Uncommon');
  });
});
