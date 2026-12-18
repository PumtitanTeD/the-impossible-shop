import type { ActionResult, DataState, MarketId, Product, Review, Submission } from '../types';

const fail = (message: string): ActionResult => ({ ok: false, message });
const done = (data: DataState, message: string): ActionResult => ({ ok: true, data, message });
const uid = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const clean = (value: string, max: number) => value.trim().slice(0, max);
const user = (s: DataState) => s.users.find(u => u.id === s.currentUserId)!;

export function buyProduct(s: DataState, productId: string): ActionResult {
  const p = s.products.find(x => x.id === productId);
  if (!p) return fail('Artifact not found.');
  if (!p.listed) return fail('This artifact is not for sale.');
  if (p.ownerId === s.currentUserId) return fail('You already own this artifact.');
  if (user(s).balance < p.price) return fail('Not enough Dream Coins.');
  const next = structuredClone(s);
  const item = next.products.find(x => x.id === productId)!;
  const buyer = next.users.find(x => x.id === s.currentUserId)!;
  const seller = next.users.find(x => x.id === item.ownerId)!;
  buyer.balance -= item.price;
  seller.balance += item.price;
  next.transactions.unshift({ id: uid(), productId, buyerId: buyer.id, sellerId: seller.id, price: item.price, createdAt: now() });
  item.ownerId = buyer.id;
  item.listed = false;
  return done(next, `${item.name} is now in your collection.`);
}

export function listProduct(s: DataState, productId: string, price: number | null): ActionResult {
  const p = s.products.find(x => x.id === productId);
  if (!p) return fail('Artifact not found.');
  if (p.ownerId !== s.currentUserId) return fail('Only the current owner can change this listing.');
  if (price !== null && (!Number.isSafeInteger(price) || price < 1 || price > 1000000)) return fail('Enter a whole price between 1 and 1,000,000 DC.');
  const next = structuredClone(s);
  const item = next.products.find(x => x.id === productId)!;
  item.listed = price !== null;
  if (price !== null) item.price = price;
  return done(next, price === null ? 'Artifact removed from sale.' : 'Artifact listed for sale.');
}

export function toggleLike(s: DataState, productId: string): ActionResult {
  if (!s.products.some(p => p.id === productId)) return fail('Artifact not found.');
  const next = structuredClone(s); const likes = next.products.find(p => p.id === productId)!.likes;
  const index = likes.indexOf(s.currentUserId);
  if (index >= 0) likes.splice(index, 1); else likes.push(s.currentUserId);
  return done(next, index >= 0 ? 'Like removed.' : 'Artifact liked.');
}

export function toggleWishlist(s: DataState, productId: string): ActionResult {
  if (!s.products.some(p => p.id === productId)) return fail('Artifact not found.');
  const next = structuredClone(s); const list = user(next).wishlist;
  const index = list.indexOf(productId);
  if (index >= 0) list.splice(index, 1); else list.push(productId);
  return done(next, index >= 0 ? 'Removed from wishlist.' : 'Added to wishlist.');
}

export function toggleFollow(s: DataState, creatorId: string): ActionResult {
  if (creatorId === s.currentUserId) return fail('You cannot follow yourself.');
  if (!s.users.some(u => u.id === creatorId)) return fail('Creator not found.');
  const next = structuredClone(s); const list = user(next).following;
  const index = list.indexOf(creatorId);
  if (index >= 0) list.splice(index, 1); else list.push(creatorId);
  return done(next, index >= 0 ? 'Creator unfollowed.' : 'Creator followed.');
}

export function reviewProduct(s: DataState, productId: string, rating: number, text: string): ActionResult {
  const p = s.products.find(x => x.id === productId);
  if (!p) return fail('Artifact not found.');
  if (!Number.isInteger(rating) || rating < 1 || rating > 5 || !clean(text, 1000)) return fail('Choose a rating and write a review.');
  const next = structuredClone(s); const reviews = next.products.find(x => x.id === productId)!.reviews;
  const existing = reviews.find(r => r.userId === s.currentUserId);
  if (existing) { existing.rating = rating; existing.text = clean(text, 1000); existing.createdAt = now(); }
  else reviews.push({ id: uid(), userId: s.currentUserId, rating, text: clean(text, 1000), createdAt: now() } as Review);
  return done(next, existing ? 'Review updated.' : 'Review posted.');
}

export function reportProduct(s: DataState, productId: string, reason: string): ActionResult {
  if (!s.products.some(p => p.id === productId)) return fail('Artifact not found.');
  if (!clean(reason, 1000)) return fail('Please give a reason.');
  const next = structuredClone(s);
  next.reports.unshift({ id: uid(), productId, userId: s.currentUserId, reason: clean(reason, 1000), status: 'open', createdAt: now() });
  return done(next, 'Report sent to the demo admin dashboard.');
}

export function submitIdea(s: DataState, input: { name: string; market: MarketId; description: string; abilities: string; notes: string }): ActionResult {
  const name = clean(input.name, 160); const description = clean(input.description, 5000);
  if (name.length < 3 || description.length < 20) return fail('Use at least 3 characters for the name and 20 for the description.');
  if (!['fantasy', 'historical', 'space', 'future'].includes(input.market)) return fail('Choose a market.');
  const next = structuredClone(s);
  next.submissions.unshift({ id: uid(), userId: s.currentUserId, name, market: input.market, description, abilities: clean(input.abilities, 2000), notes: clean(input.notes, 2000), status: 'pending', createdAt: now() } as Submission);
  return done(next, 'Idea submitted for review.');
}

export function reviewSubmission(s: DataState, submissionId: string, decision: 'approved' | 'rejected'): ActionResult {
  if (!s.adminMode) return fail('Open the demo admin mode first.');
  const original = s.submissions.find(x => x.id === submissionId);
  if (!original || original.status !== 'pending') return fail('This submission is no longer pending.');
  const next = structuredClone(s); const sub = next.submissions.find(x => x.id === submissionId)!;
  sub.status = decision;
  if (decision === 'approved') {
    const number = Math.max(20, ...next.products.map(p => Number(p.id.match(/^OVL-(\d+)$/)?.[1] || 0))) + 1;
    const id = `OVL-${String(number).padStart(3, '0')}`;
    sub.productId = id;
    next.products.push({ id, name: sub.name, description: sub.description, market: sub.market, abilities: sub.abilities, notes: sub.notes, creatorId: sub.userId, ownerId: sub.userId, price: 500, rarity: 'Uncommon', listed: false, likes: [], reviews: [], image: `/assets/placeholders/${sub.market}.svg` } as Product);
  }
  return done(next, decision === 'approved' ? 'Idea approved and added to the creator’s collection.' : 'Idea rejected.');
}

export function resolveReport(s: DataState, reportId: string): ActionResult {
  if (!s.adminMode) return fail('Open the demo admin mode first.');
  const next = structuredClone(s); const report = next.reports.find(r => r.id === reportId);
  if (!report) return fail('Report not found.');
  report.status = 'resolved';
  return done(next, 'Report marked resolved.');
}

export function adminRemoveListing(s: DataState, productId: string): ActionResult {
  if (!s.adminMode) return fail('Open the demo admin mode first.');
  const next = structuredClone(s); const product = next.products.find(p => p.id === productId);
  if (!product) return fail('Artifact not found.');
  if (!product.listed) return fail('This artifact is already off the market.');
  product.listed = false;
  return done(next, 'Listing removed. The current owner still owns the artifact.');
}
