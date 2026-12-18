import type { MarketId, Product, Rarity } from '../../types';

export type CatalogSort = 'default' | 'name-asc' | 'name-desc';
export type CatalogFilters = { query: string; market: MarketId | 'all'; rarity: Rarity | 'all'; sort: CatalogSort };

export function searchCatalog(products: Product[], query: string): Product[] {
  const term = query.trim().toLocaleLowerCase();
  if (!term) return products;
  return products.filter(product =>
    `${product.id} ${product.name} ${product.description} ${product.market} ${product.abilities ?? ''} ${product.notes ?? ''}`.toLocaleLowerCase().includes(term));
}

export function sortCatalog(products: Product[], sort: CatalogSort): Product[] {
  if (sort === 'default') return products;
  return [...products].sort((a, b) => {
    const order = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    return (sort === 'name-asc' ? order : -order) || a.id.localeCompare(b.id);
  });
}

export function filterCatalog(products: Product[], filters: CatalogFilters): Product[] {
  return sortCatalog(searchCatalog(products, filters.query).filter(product =>
    (filters.market === 'all' || product.market === filters.market) &&
    (filters.rarity === 'all' || product.rarity === filters.rarity)), filters.sort);
}
