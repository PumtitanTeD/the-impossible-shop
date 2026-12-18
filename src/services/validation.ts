import type { DataState, Product, User } from '../types';

const markets = ['fantasy', 'historical', 'space', 'future'];
const rarities = ['Uncommon', 'Rare', 'Legendary', 'Mythic'];
const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown, max = 5000): value is string => typeof value === 'string' && value.length > 0 && value.length <= max;
const idsUnique = (ids: string[]) => new Set(ids).size === ids.length;

export function validateState(value: unknown): value is DataState {
  if (!object(value) || value.schemaVersion !== 1 || !Array.isArray(value.users) || !Array.isArray(value.products) || !Array.isArray(value.submissions) || !Array.isArray(value.transactions) || !Array.isArray(value.reports)) return false;
  if (value.users.length < 1 || value.users.length > 100 || value.products.length > 10000 || value.submissions.length > 10000 || value.transactions.length > 50000 || value.reports.length > 50000) return false;
  const users = value.users as User[];
  const products = value.products as Product[];
  if (!users.every(u => object(u) && text(u.id, 80) && text(u.name, 120) && Number.isSafeInteger(u.balance) && u.balance >= 0 && Array.isArray(u.wishlist) && u.wishlist.every(x => text(x, 80)) && idsUnique(u.wishlist) && Array.isArray(u.following) && u.following.every(x => text(x, 80)) && idsUnique(u.following))) return false;
  if (!idsUnique(users.map(u => u.id)) || !text(value.currentUserId, 80) || !users.some(u => u.id === value.currentUserId) || typeof value.adminMode !== 'boolean') return false;
  if (!products.every(p => object(p) && text(p.id, 80) && text(p.name, 160) && text(p.description, 5000) && markets.includes(p.market) && users.some(u => u.id === p.creatorId) && users.some(u => u.id === p.ownerId) && Number.isSafeInteger(p.price) && p.price > 0 && rarities.includes(p.rarity) && typeof p.listed === 'boolean' && Array.isArray(p.likes) && p.likes.every(x => users.some(u => u.id === x)) && idsUnique(p.likes) && Array.isArray(p.reviews) && p.reviews.every(r => object(r) && text(r.id, 80) && users.some(u => u.id === r.userId) && Number.isInteger(r.rating) && r.rating >= 1 && r.rating <= 5 && text(r.text, 1000) && text(r.createdAt, 80)) && text(p.image, 300) && p.image.startsWith('/assets/placeholders/'))) return false;
  if (!idsUnique(products.map(p => p.id))) return false;
  if (!users.every(u => u.wishlist.every(id => products.some(p => p.id === id)) && u.following.every(id => users.some(other => other.id === id && id !== u.id)))) return false;
  if (!value.submissions.every(s => object(s) && text(s.id, 80) && users.some(u => u.id === s.userId) && text(s.name, 160) && text(s.market) && markets.includes(s.market) && text(s.description, 5000) && typeof s.abilities === 'string' && s.abilities.length <= 2000 && typeof s.notes === 'string' && s.notes.length <= 2000 && text(s.status) && ['pending', 'approved', 'rejected'].includes(s.status) && text(s.createdAt, 80) && (s.status !== 'approved' || products.some(p => p.id === s.productId)))) return false;
  if (!idsUnique(value.submissions.map(s => s.id))) return false;
  if (!value.transactions.every(t => object(t) && text(t.id, 80) && products.some(p => p.id === t.productId) && users.some(u => u.id === t.buyerId) && users.some(u => u.id === t.sellerId) && t.buyerId !== t.sellerId && typeof t.price === 'number' && Number.isSafeInteger(t.price) && t.price > 0 && text(t.createdAt, 80))) return false;
  if (!idsUnique(value.transactions.map(t => t.id))) return false;
  if (!value.reports.every(r => object(r) && text(r.id, 80) && products.some(p => p.id === r.productId) && users.some(u => u.id === r.userId) && text(r.reason, 1000) && text(r.status) && ['open', 'resolved'].includes(r.status) && text(r.createdAt, 80))) return false;
  return idsUnique(value.reports.map(r => r.id));
}
