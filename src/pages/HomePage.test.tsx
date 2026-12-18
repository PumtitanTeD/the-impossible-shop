import { expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { FeedbackProvider } from '../components/Feedback';
import { HomeHeader } from '../components/HomeHeader';
import type { ApiMarket } from '../services/apiModels';
import type { Product, User } from '../types';
import { HomePage } from './HomePage';

const fixture = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));
vi.mock('../store/useShop', () => ({ useShop: (select: (state: Record<string, unknown>) => unknown) => select(fixture.current) }));

it('renders four market routes, catalog creations and the current API wallet amount', () => {
  const ids = ['fantasy', 'historical', 'space', 'future'] as const;
  // The API is free to return a different order; the illustrated gateways are not.
  const markets: ApiMarket[] = (['fantasy', 'future', 'historical', 'space'] as const).map(id => ({ id, name: `${id} Market`, shortName: id, tagline: id, description: id, symbol: '✦', tone: id }));
  const products: Product[] = ids.map((id, index) => ({ id: `artifact-${index}`, name: `${id} artifact`, description: `A creation from ${id}`, market: id, creatorId: 'maker', ownerId: 'maker', price: 100 + index, rarity: 'Rare', listed: true, likes: [], reviews: [], image: `/assets/placeholders/${id}.svg` }));
  const users: User[] = [{ id: 'visitor', name: 'Traveler', balance: 2350, wishlist: [], following: [] }, { id: 'maker', name: 'Maker', balance: 0, wishlist: [], following: [] }];
  fixture.current = { identity: { id: 'visitor', name: 'Traveler', username: 'traveler', email: 'traveler@example.test', role: 'USER', emailVerified: true }, markets, rankings: products, busy: false, wishlist: vi.fn(), like: vi.fn(), data: { schemaVersion: 1, users, products, submissions: [{ id: 'own', userId: 'visitor', name: 'My idea', market: 'fantasy', description: '', abilities: '', notes: '', status: 'pending', createdAt: '2026-10-19T00:00:00Z' }, { id: 'other', userId: 'maker', name: 'Private idea', market: 'space', description: '', abilities: '', notes: '', status: 'pending', createdAt: '2026-10-19T00:00:00Z' }], transactions: [], reports: [], currentUserId: 'visitor', adminMode: false } };
  const html = renderToStaticMarkup(<MemoryRouter><FeedbackProvider><HomeHeader/><HomePage/></FeedbackProvider></MemoryRouter>);
  for (const id of ids) {
    expect(html).toContain(`href="/markets/${id}"`);
    expect(html).toContain(`${id} artifact`);
  }
  const gateways = html.slice(html.indexOf('class="home-portal-grid"'), html.indexOf('class="home-hero-copy"'));
  const positions = ids.map(id => gateways.indexOf(`href="/markets/${id}"`));
  expect(positions.every(position => position >= 0)).toBe(true);
  expect(positions).toEqual([...positions].sort((a, b) => a - b));
  expect(gateways).toContain('class="home-central-gateway"');
  expect(html).toContain('2,350');
  expect(html).toContain('href="/creators/maker"');
  expect(html).toContain('href="/products/artifact-0"');
  expect(html).toContain('My idea');
  expect(html).not.toContain('Private idea');
});
