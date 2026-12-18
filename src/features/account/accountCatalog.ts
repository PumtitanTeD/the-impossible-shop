import type { MarketId, Product, Rarity } from '../../types';

export type AccountSort = 'name' | 'price' | 'rarity';
export type ListingFilter = 'all' | 'listed' | 'unlisted';

const rarityOrder: Record<Rarity, number> = { Mythic: 0, Legendary: 1, Rare: 2, Uncommon: 3 };

export function filterAccountProducts(
  products: Product[],
  options: { query: string; market: MarketId | 'all'; rarity: Rarity | 'all'; listing: ListingFilter; sort: AccountSort },
): Product[] {
  const query = options.query.trim().toLocaleLowerCase();
  return products.filter(product =>
    (!query || `${product.name} ${product.id}`.toLocaleLowerCase().includes(query)) &&
    (options.market === 'all' || product.market === options.market) &&
    (options.rarity === 'all' || product.rarity === options.rarity) &&
    (options.listing === 'all' || product.listed === (options.listing === 'listed')),
  ).sort((a, b) => {
    if (options.sort === 'price') {
      if (a.listed !== b.listed) return a.listed ? -1 : 1;
      return a.listed && b.listed ? a.price - b.price || a.name.localeCompare(b.name) : a.name.localeCompare(b.name);
    }
    if (options.sort === 'rarity') return rarityOrder[a.rarity] - rarityOrder[b.rarity] || a.name.localeCompare(b.name);
    return a.name.localeCompare(b.name);
  });
}
