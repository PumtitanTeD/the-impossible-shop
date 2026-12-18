import { describe, expect, it } from 'vitest';
import { seedState } from '../data/seed';
import { adminRemoveListing, buyProduct, listProduct, reviewSubmission, submitIdea, toggleLike, toggleWishlist } from './domain';
import { validateState } from './validation';

describe('virtual ownership and Dream Coins', () => {
  it('moves one artifact and DC together and records the trade', () => {
    const before = seedState();
    const result = buyProduct(before, 'OVL-002');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.products.find(p => p.id === 'OVL-002')).toMatchObject({ ownerId: 'nova', listed: false });
    expect(result.data.users.find(u => u.id === 'nova')?.balance).toBe(9060);
    expect(result.data.users.find(u => u.id === 'lumi')?.balance).toBe(10940);
    expect(result.data.transactions[0]).toMatchObject({ productId: 'OVL-002', buyerId: 'nova', sellerId: 'lumi', price: 940 });
    expect(before.products.find(p => p.id === 'OVL-002')?.ownerId).toBe('lumi');
    expect(validateState(result.data)).toBe(true);
  });
  it('rejects own, unlisted, insufficient funds, and repeat purchase', () => {
    const state = seedState();
    expect(buyProduct(state, 'OVL-001').ok).toBe(false);
    expect(buyProduct(state, 'OVL-004').ok).toBe(false);
    state.users.find(u => u.id === 'nova')!.balance = 0;
    expect(buyProduct(state, 'OVL-002').ok).toBe(false);
    state.users.find(u => u.id === 'nova')!.balance = 10000;
    const first = buyProduct(state, 'OVL-002');
    if (!first.ok) throw new Error('Purchase unexpectedly failed');
    expect(buyProduct(first.data, 'OVL-002').ok).toBe(false);
  });
  it('lets only the owner list at a valid whole price', () => {
    const state = seedState();
    expect(listProduct(state, 'OVL-002', 500).ok).toBe(false);
    expect(listProduct(state, 'OVL-001', -1).ok).toBe(false);
    expect(listProduct(state, 'OVL-001', 1.5).ok).toBe(false);
    const result = listProduct(state, 'OVL-004', 1300);
    expect(result.ok && result.data.products.find(p => p.id === 'OVL-004')?.listed).toBe(true);
  });
  it('lets demo admin remove a listing without changing its owner', () => {
    const state = seedState();
    expect(adminRemoveListing(state, 'OVL-002').ok).toBe(false);
    state.adminMode = true;
    const removed = adminRemoveListing(state, 'OVL-002');
    expect(removed.ok && removed.data.products.find(p => p.id === 'OVL-002')).toMatchObject({ listed: false, ownerId: 'lumi' });
  });
});

describe('submission and social state', () => {
  it('approves an idea as a unique, owned, unlisted artifact', () => {
    const submitted = submitIdea(seedState(), { name: 'The Quiet Sun', market: 'space', description: 'A small sun that gives warmth without casting a shadow.', abilities: 'Gentle light', notes: '' });
    if (!submitted.ok) throw new Error('Submission failed');
    expect(reviewSubmission(submitted.data, submitted.data.submissions[0].id, 'approved').ok).toBe(false);
    submitted.data.adminMode = true;
    const approved = reviewSubmission(submitted.data, submitted.data.submissions[0].id, 'approved');
    if (!approved.ok) throw new Error('Approval failed');
    expect(approved.data.products).toHaveLength(21);
    expect(approved.data.products.at(-1)).toMatchObject({ id: 'OVL-021', creatorId: 'nova', ownerId: 'nova', listed: false });
    expect(reviewSubmission(approved.data, submitted.data.submissions[0].id, 'approved').ok).toBe(false);
    expect(validateState(approved.data)).toBe(true);
  });
  it('toggles likes and wishlist per demo user', () => {
    const liked = toggleLike(seedState(), 'OVL-002');
    if (!liked.ok) throw new Error('Like failed');
    expect(liked.data.products.find(p => p.id === 'OVL-002')?.likes).toEqual(['nova']);
    const unliked = toggleLike(liked.data, 'OVL-002');
    expect(unliked.ok && unliked.data.products.find(p => p.id === 'OVL-002')?.likes).toEqual([]);
    const saved = toggleWishlist(seedState(), 'OVL-002');
    expect(saved.ok && saved.data.users.find(u => u.id === 'nova')?.wishlist).toEqual(['OVL-002']);
  });
  it('rejects malformed imported state', () => {
    const state = seedState();
    state.products[0].ownerId = 'missing';
    expect(validateState(state)).toBe(false);
    expect(validateState({ schemaVersion: 999 })).toBe(false);
  });
});
