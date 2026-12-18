import { expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { HomeHeader } from '../components/HomeHeader';
import { marketOrder, marketPresentation, matchesMarketTheme } from '../data/marketPresentation';
import seedProducts from '../data/products.json';
import type { ApiMarket } from '../services/apiModels';
import type { Product, User } from '../types';
import { MarketPage } from './MarketPage';

const fixture = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));
vi.mock('../store/useShop', () => ({ useShop: (select: (state: Record<string, unknown>) => unknown) => select(fixture.current) }));

it('uses one market structure and correct cross-market routes for all four worlds', () => {
  const markets: ApiMarket[] = marketOrder.map(id => ({ id, name: `${id} Market`, shortName: id, tagline: `${id} creations`, description: id, symbol: '✦', tone: id }));
  const products: Product[] = marketOrder.map((id, index) => ({ id: `product-${id}`, name: `${id} relic`, description: `${id} story`, market: id, creatorId: 'maker', ownerId: 'maker', price: 100 + index, rarity: 'Rare', listed: true, likes: [], reviews: [], image: `/assets/placeholders/${id}.svg` }));
  const users: User[] = [{ id: 'maker', name: 'Maker', balance: 0, wishlist: [], following: [] }];
  fixture.current = { markets: [markets[3], markets[1], markets[0], markets[2]], data: { products, users, submissions: [], currentUserId: '' }, identity: null, searchProducts: vi.fn(), catalogRevision: 1 };
  for (const id of marketOrder) {
    const html = renderToStaticMarkup(<MemoryRouter initialEntries={[`/markets/${id}`]}><HomeHeader market/><Routes><Route path="/markets/:marketId" element={<MarketPage/>}/></Routes></MemoryRouter>);
    expect(html).toContain(marketPresentation[id].headline.replaceAll("'", '&#x27;'));
    expect(html).toContain('From the shop&#x27;s curators');
    expect(html).toContain('Featured story');
    expect(html).toContain('Featured Creations');
    expect(html).toContain('Collector Recommendations');
    expect(html).toContain('Explore Other Markets');
    expect(html).toContain(`href="/products/product-${id}"`);
    expect(html).toContain('href="/creators/maker"');
    expect(html).toContain(`href="/markets/${id}"`);
    const strip = html.slice(html.indexOf('class="market-world-strip"'), html.indexOf('class="market-tools"'));
    const positions = marketOrder.map(world => strip.indexOf(`href="/markets/${world}"`));
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(html).toContain('href="/#worlds"');
  }
});

it('theme chips match product text and leave unmatched products out', () => {
  const product: Product = { id: 'item', name: 'Clockwork Oracle', description: 'A mechanical seer from an empire.', market: 'historical', creatorId: 'maker', ownerId: 'maker', price: 50, rarity: 'Rare', listed: true, likes: [], reviews: [], image: '/assets/placeholders/historical.svg' };
  expect(matchesMarketTheme(product, marketPresentation.historical.themes[3])).toBe(true);
  expect(matchesMarketTheme(product, marketPresentation.historical.themes[4])).toBe(false);
  for (const id of marketOrder) for (const theme of marketPresentation[id].themes) {
    expect(seedProducts.some(item => item.market === id && theme.keywords.some(keyword => `${item.name} ${item.description}`.toLowerCase().includes(keyword)))).toBe(true);
  }
});
