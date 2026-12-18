import { describe, expect, it } from 'vitest';
import seedProducts from '../../data/products.json';
import { relatedProducts, tradeView } from './tradeView';
import type { Product } from '../../types';

const products = seedProducts as Product[];

describe('product detail trade states', () => {
  it('covers all 20 seed artifacts and keeps current listing status authoritative', () => {
    expect(products).toHaveLength(20);
    expect(new Set(products.map(item => item.id)).size).toBe(20);
    for (const market of ['fantasy', 'historical', 'space', 'future']) {
      expect(products.filter(item => item.market === market)).toHaveLength(5);
    }
    for (const product of products) {
      expect(tradeView(product, product.ownerId, 10_000)).toBe('owner');
      expect(tradeView(product, undefined, undefined)).toBe(product.listed ? 'sign-in' : 'not-listed');
      expect(tradeView(product, 'another-collector', 0)).toBe(product.listed ? 'insufficient' : 'not-listed');
      expect(tradeView(product, 'another-collector', product.price)).toBe(product.listed ? 'available' : 'not-listed');
      expect(relatedProducts(product, products)).toHaveLength(4);
      expect(relatedProducts(product, products).every(item => item.market === product.market && item.id !== product.id)).toBe(true);
    }
  });

  it('never offers purchase when a listing is removed or buyer owns the item', () => {
    const listed = products.find(item => item.listed)!;
    expect(tradeView({ ...listed, listed: false }, 'another-collector', 10_000)).toBe('not-listed');
    expect(tradeView({ ...listed, ownerId: 'another-collector' }, 'another-collector', 10_000)).toBe('owner');
  });
});
