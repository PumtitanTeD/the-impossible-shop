// Exercises the real Zustand store against the running Vite proxy and Supabase.
// It leaves suspended QA accounts and archived products for audit.
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import { createDatabase } from '../server/dist/src/db.js';
import { assertDatabaseWriteAuthorized } from '../server/scripts/database-write-guard.mjs';

if (!process.argv.includes('--write-qa-data')) throw new Error('Pass --write-qa-data; QA records remain in Supabase');
assertDatabaseWriteAuthorized('store-write-test', 'runtime');
process.env.SUPABASE_CA_CERT_PATH = resolve('server/private/supabase-ca.crt');
const realFetch = globalThis.fetch;
let cookie = ''; let userId; let checks = 0;
const userIds = []; const productIds = [];
const check = (condition, label) => { assert.ok(condition, label); checks++; };
async function ensureRateCapacity(minimum) {
  const response = await realFetch('http://localhost:5173/backend/health', { headers: { Origin: 'http://localhost:5173' } });
  const remaining = Number(response.headers.get('x-ratelimit-remaining') ?? 0);
  if (response.status === 429 || remaining < minimum) {
    const seconds = Math.max(1, Number(response.headers.get('x-ratelimit-reset') ?? 60));
    console.log(JSON.stringify({ waitingForRateLimitSeconds: seconds + 1 }));
    await new Promise(resolve => setTimeout(resolve, (seconds + 1) * 1000));
  }
}
globalThis.fetch = async (input, init = {}) => {
  const url = typeof input === 'string' && input.startsWith('/backend') ? `http://localhost:5173${input}` : input;
  const headers = new Headers(init.headers);
  headers.set('Origin', 'http://localhost:5173');
  if (cookie) headers.set('Cookie', cookie);
  const response = await realFetch(url, { ...init, headers });
  const setCookie = response.headers.get('set-cookie');
  if (setCookie) cookie = setCookie.split(';')[0];
  return response;
};
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
const db = createDatabase();
try {
  await db.$connect();
  await ensureRateCapacity(85);
  const { useShop } = await server.ssrLoadModule('/src/store/useShop.ts');
  await useShop.getState().hydrate();
  check(useShop.getState().ready && !useShop.getState().error, 'anonymous store hydration');
  check(useShop.getState().markets.length === 4 && useShop.getState().data.products.length === 20, 'markets and products mapped');
  check(useShop.getState().rankings.length === 4, 'Backend rankings mapped');
  const username = `qastore${randomBytes(5).toString('hex')}`;
  const password = `Qa${randomBytes(20).toString('hex')}9!`;
  const created = await useShop.getState().register({ username, email: `${username}@example.test`, password, displayName: 'Store QA' });
  check(created.ok, `store register: ${created.message}`);
  userId = useShop.getState().identity?.id;
  if (userId) userIds.push(userId);
  check(Boolean(userId) && useShop.getState().data.currentUserId === userId, 'identity mapped to Zustand');
  check(useShop.getState().data.users.find(user => user.id === userId)?.balance === 10000, 'wallet mapped');
  check((await useShop.getState().wishlist('OVL-001')).ok, 'wishlist mutation');
  check((await useShop.getState().like('OVL-001')).ok, 'like mutation');
  check(useShop.getState().data.users.find(user => user.id === userId)?.wishlist.includes('OVL-001'), 'wishlist state refreshed');
  check(useShop.getState().data.products.find(product => product.id === 'OVL-001')?.likes.includes('self'), 'like state refreshed');
  await useShop.getState().hydrate();
  check(useShop.getState().identity?.id === userId, 'session persists across hydration');
  check(useShop.getState().data.users.find(user => user.id === userId)?.wishlist.includes('OVL-001'), 'wishlist persists across hydration');
  check((await useShop.getState().submit({ name: `Store Idea ${username}`, market: 'space', description: 'A virtual object submitted by a store integration test.', abilities: 'Echoes starlight', notes: '' })).ok, 'submission mutation');
  check(useShop.getState().data.submissions.some(row => row.userId === userId && row.status === 'pending'), 'submission state refreshed');
  const submissionId = useShop.getState().data.submissions.find(row => row.userId === userId && row.status === 'pending')?.id;
  check((await useShop.getState().logout()).ok && !useShop.getState().identity, 'logout clears private store');
  check((await useShop.getState().login(username, password)).ok, 'login via store');
  check(useShop.getState().identity?.id === userId, 'login restores same user');
  await useShop.getState().logout();
  await ensureRateCapacity(75);
  const adminName = `qaadm${randomBytes(5).toString('hex')}`;
  const adminPassword = `Qa${randomBytes(20).toString('hex')}9!`;
  check((await useShop.getState().register({ username: adminName, email: `${adminName}@example.test`, password: adminPassword, displayName: 'Store Admin QA' })).ok, 'QA Admin account registered');
  const adminId = useShop.getState().identity?.id; if (adminId) userIds.push(adminId);
  await db.user.update({ where: { id: adminId }, data: { role: 'ADMIN' } });
  await useShop.getState().hydrate();
  check(useShop.getState().identity?.role === 'ADMIN' && !!useShop.getState().adminOverview, `Admin role and dashboard loaded from database: role=${useShop.getState().identity?.role}, error=${useShop.getState().error}`);
  check((await useShop.getState().decide(submissionId, 'approved')).ok, 'Admin approves submission');
  const productId = useShop.getState().data.submissions.find(row => row.id === submissionId)?.productId;
  check(Boolean(productId) && useShop.getState().data.products.find(row => row.id === productId)?.ownerId === userId, 'approved product belongs to submitter');
  if (productId) productIds.push(productId);
  await useShop.getState().logout();
  await ensureRateCapacity(35);
  check((await useShop.getState().login(username, password)).ok, 'seller signs back in');
  check(useShop.getState().data.products.some(row => row.id === productId && row.ownerId === userId && !row.listed), 'approved product in unlisted collection');
  check((await useShop.getState().list(productId, 75)).ok, 'owner lists artifact');
  check(useShop.getState().data.products.find(row => row.id === productId)?.price === 75, 'listing price refreshed');
  await useShop.getState().logout();
  await ensureRateCapacity(45);
  const buyerName = `qabuy${randomBytes(5).toString('hex')}`;
  const buyerPassword = `Qa${randomBytes(20).toString('hex')}9!`;
  check((await useShop.getState().register({ username: buyerName, email: `${buyerName}@example.test`, password: buyerPassword, displayName: 'Store Buyer QA' })).ok, 'buyer registered');
  const buyerId = useShop.getState().identity?.id; if (buyerId) userIds.push(buyerId);
  check((await useShop.getState().follow(userId)).ok, 'buyer follows creator');
  check(useShop.getState().data.users.find(row => row.id === buyerId)?.following.includes(userId), 'follow state refreshed');
  check((await useShop.getState().buy(productId)).ok, 'buyer acquires artifact');
  check(useShop.getState().data.products.find(row => row.id === productId)?.ownerId === buyerId, 'single owner refreshed');
  check(useShop.getState().data.users.find(row => row.id === buyerId)?.balance === 9925, 'buyer wallet debited 75 DC');
  check(useShop.getState().walletEntries.some(row => row.delta === -75), 'buyer ledger refreshed');
  check(!(await useShop.getState().adminAdjustWallet(buyerId, { type: 'ADMIN_REWARD', amount: 5, reason: 'Denied QA grant' }, randomUUID())).ok, 'USER cannot use Admin adjustment');
  await useShop.getState().logout();
  await ensureRateCapacity(45);
  check((await useShop.getState().login(adminName, adminPassword)).ok, 'Admin signs back in');
  check((await useShop.getState().adminAdjustWallet(buyerId, { type: 'ADMIN_REWARD', amount: 10, reason: 'Store integration QA reward' }, randomUUID())).ok, 'Admin adjusts buyer wallet');
  check(useShop.getState().adminAudit.some(row => row.action === 'ADJUST_WALLET' && row.targetId === buyerId), 'Admin audit refreshed');
  await useShop.getState().logout();
  await ensureRateCapacity(35);
  check((await useShop.getState().login(buyerName, buyerPassword)).ok, 'buyer signs back in');
  check(useShop.getState().data.users.find(row => row.id === buyerId)?.balance === 9935, 'wallet survives session refresh and Admin grant');
  check(useShop.getState().data.products.find(row => row.id === productId)?.ownerId === buyerId, 'ownership survives session refresh');
  await useShop.getState().logout();
  await ensureRateCapacity(20);
  check((await useShop.getState().login(username, password)).ok, 'seller signs back in again');
  check(useShop.getState().data.users.find(row => row.id === userId)?.balance === 10075, 'seller wallet credited 75 DC');
  console.log(JSON.stringify({ status: 'PASS', checks, transport: 'Zustand -> API client -> Vite proxy -> Supabase', qaUsers: userIds.length, qaProducts: productIds.length }));
} catch (error) {
  console.error(JSON.stringify({ status: 'FAIL', checks, reason: error instanceof Error ? error.message : 'unknown' }));
  process.exitCode = 1;
} finally {
  globalThis.fetch = realFetch;
  if (userIds.length) {
    const qaProducts = await db.product.findMany({ where: { creatorId: { in: userIds }, name: { startsWith: 'Store Idea' } }, select: { id: true } });
    const ids = qaProducts.map(row => row.id);
    if (ids.length) {
      await db.listing.updateMany({ where: { productId: { in: ids }, status: 'ACTIVE' }, data: { status: 'CANCELLED' } });
      await db.product.updateMany({ where: { id: { in: ids } }, data: { status: 'ARCHIVED' } });
    }
    await db.session.updateMany({ where: { userId: { in: userIds }, revokedAt: null }, data: { revokedAt: new Date() } });
    await db.user.updateMany({ where: { id: { in: userIds } }, data: { status: 'SUSPENDED', role: 'USER' } });
    console.log(JSON.stringify({ qaAccountsSuspended: userIds.length, qaProductsArchived: ids.length, qaRecordsRetainedForAudit: true }));
  }
  await db.$disconnect();
  await server.close();
}
