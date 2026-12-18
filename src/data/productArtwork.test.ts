import { describe, expect, it } from 'vitest';
import products from './products.json';
import { fallbackProductImage, nextProductImageFallback, productArtwork, productImageFor, productThumbnailFor } from './productArtwork';
import type { MarketId } from '../types';

describe('product artwork mapping', () => {
  it('maps only reviewed IDs and keeps the two missing pieces on their original placeholders', () => {
    const ids = new Set(products.map(product => product.id));
    expect(products).toHaveLength(20);
    expect(Object.keys(productArtwork)).toHaveLength(18);
    expect(Object.keys(productArtwork).every(id => ids.has(id))).toBe(true);
    expect(new Set(Object.values(productArtwork)).size).toBe(18);
    for (const product of products) {
      const resolved = productImageFor(product.id, product.image);
      if (product.id === 'OVL-012' || product.id === 'OVL-013') expect(resolved).toBe(product.image);
      else expect(resolved).toBe(`/assets/products/${product.id.toLowerCase()}.jpg`);
      expect(resolved.startsWith('/assets/')).toBe(true);
      expect(productThumbnailFor(product.id, resolved)).toBe(product.id === 'OVL-012' || product.id === 'OVL-013'
        ? product.image : `/assets/products/${product.id.toLowerCase()}-thumb.jpg`);
    }
  });

  it('falls back to the original per-product SVG, then market SVG when needed', () => {
    expect(nextProductImageFallback('/assets/products/ovl-001-thumb.jpg', 'OVL-001', 'fantasy')).toBe('/assets/products/ovl-001.jpg');
    expect(nextProductImageFallback('/assets/products/ovl-001.jpg', 'OVL-001', 'fantasy')).toBe('/assets/placeholders/ovl-001.svg');
    expect(nextProductImageFallback('/assets/placeholders/ovl-001.svg', 'OVL-001', 'fantasy')).toBe('/assets/placeholders/fantasy.svg');
    expect(nextProductImageFallback('/assets/placeholders/fantasy.svg', 'OVL-001', 'fantasy')).toBeNull();
    expect(fallbackProductImage('CUSTOM-1', 'future' as MarketId)).toBe('/assets/placeholders/future.svg');
    expect(productImageFor('CUSTOM-1', '/custom.png')).toBe('/custom.png');
  });
});
