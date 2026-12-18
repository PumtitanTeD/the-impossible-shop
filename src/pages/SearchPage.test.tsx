import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { staticMarkets, staticProducts } from '../data/staticCatalog';
import { SearchPage } from './SearchPage';

vi.mock('../config/staticShowcase', () => ({ staticShowcase: true }));
vi.mock('../store/useShop', () => ({ useShop: (select: (state: Record<string, unknown>) => unknown) => select({ data: { products: staticProducts }, markets: staticMarkets }) }));
vi.mock('../components/ProductCard', () => ({ ProductCard: ({ product }: { product: { id: string; name: string } }) => <a href={`/products/${product.id}`}>{product.name}</a> }));

function renderSearch(url: string) {
  return renderToStaticMarkup(<MemoryRouter initialEntries={[url]}><Routes><Route path="/search" element={<SearchPage/>}/></Routes></MemoryRouter>);
}

it('opens the full 20-item catalog through a direct search route', () => {
  const html = renderSearch('/search');
  expect(html).toContain('20 artifacts found');
  expect(html.match(/href="\/products\/OVL-/g)).toHaveLength(20);
  expect(html).toContain('href="/markets/fantasy"');
  expect(html).toContain('href="/markets/future"');
});

it('restores combined search, market, rarity and sort controls from URL parameters', () => {
  const html = renderSearch('/search?q=dragon&market=fantasy&rarity=Legendary&sort=name-desc');
  expect(html).toContain('1 artifact found');
  expect(html).toContain('href="/products/OVL-002"');
  expect(html).not.toContain('href="/products/OVL-001"');
  expect(html).toContain('value="fantasy" selected=""');
  expect(html).toContain('value="Legendary" selected=""');
  expect(html).toContain('value="name-desc" selected=""');
  expect(html).toContain('Clear search');
  expect(html).toContain('Reset filters');
});

it('shows an empty result with a working route back to all artifacts', () => {
  const html = renderSearch('/search?q=no-such-artifact-111');
  expect(html).toContain('0 artifacts found');
  expect(html).toContain('No artifacts found');
  expect(html).toContain('href="/search"');
});
