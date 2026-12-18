import type { Product } from '../../types';

export type TradeView = 'owner' | 'not-listed' | 'sign-in' | 'insufficient' | 'available';

export function tradeView(product: Product, userId?: string, balance?: number): TradeView {
  if (userId && product.ownerId === userId) return 'owner';
  if (!product.listed) return 'not-listed';
  if (!userId) return 'sign-in';
  if ((balance ?? 0) < product.price) return 'insufficient';
  return 'available';
}

export function relatedProducts(product: Product, catalog: Product[]): Product[] {
  return catalog.filter(item => item.market === product.market && item.id !== product.id).slice(0, 4);
}
