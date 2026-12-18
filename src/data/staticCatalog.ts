import marketsJson from './markets.json';
import productsJson from './products.json';
import { productImageFor } from './productArtwork';
import type { ApiMarket } from '../services/apiModels';
import type { Product } from '../types';

export const staticMarkets = marketsJson as ApiMarket[];

// The local product file is a catalog snapshot. Trading, ownership and social
// fields in that file are sample values and must never appear as live data.
export const staticProducts: Product[] = (productsJson as Product[]).map(product => ({
  ...product,
  image: productImageFor(product.id, product.image),
  creatorId: '',
  ownerId: '',
  price: 0,
  listed: false,
  likes: [],
  reviews: [],
}));
