import type { MarketId } from '../types';

// These are local, reviewed images. OVL-012 and OVL-013 retain their API SVGs
// until matching artwork is supplied; no catalog or database value is changed.
export const productArtwork: Readonly<Record<string, string>> = {
  'OVL-001': '/assets/products/ovl-001.jpg',
  'OVL-002': '/assets/products/ovl-002.jpg',
  'OVL-003': '/assets/products/ovl-003.jpg',
  'OVL-004': '/assets/products/ovl-004.jpg',
  'OVL-005': '/assets/products/ovl-005.jpg',
  'OVL-006': '/assets/products/ovl-006.jpg',
  'OVL-007': '/assets/products/ovl-007.jpg',
  'OVL-008': '/assets/products/ovl-008.jpg',
  'OVL-009': '/assets/products/ovl-009.jpg',
  'OVL-010': '/assets/products/ovl-010.jpg',
  'OVL-011': '/assets/products/ovl-011.jpg',
  'OVL-014': '/assets/products/ovl-014.jpg',
  'OVL-015': '/assets/products/ovl-015.jpg',
  'OVL-016': '/assets/products/ovl-016.jpg',
  'OVL-017': '/assets/products/ovl-017.jpg',
  'OVL-018': '/assets/products/ovl-018.jpg',
  'OVL-019': '/assets/products/ovl-019.jpg',
  'OVL-020': '/assets/products/ovl-020.jpg',
};

export function productImageFor(id: string, apiImage: string): string {
  return productArtwork[id] ?? apiImage;
}

export function productThumbnailFor(id: string, image: string): string {
  const artwork = productArtwork[id];
  return artwork ? artwork.replace(/\.jpg$/, '-thumb.jpg') : image;
}

export function fallbackProductImage(id: string, market: MarketId): string {
  return /^OVL-0(?:0[1-9]|1[0-9]|20)$/.test(id)
    ? `/assets/placeholders/${id.toLowerCase()}.svg`
    : `/assets/placeholders/${market}.svg`;
}

export function nextProductImageFallback(current: string, id: string, market: MarketId): string | null {
  const artwork = productArtwork[id];
  if (artwork && current.endsWith(productThumbnailFor(id, artwork))) return artwork;
  const exact = fallbackProductImage(id, market);
  const generic = `/assets/placeholders/${market}.svg`;
  if (current.endsWith(generic)) return null;
  if (current.endsWith(exact)) return exact === generic ? null : generic;
  return exact;
}
