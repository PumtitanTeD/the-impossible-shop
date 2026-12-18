import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createDatabase, type SqliteDatabase as Database } from './sqlite-db.js';
import { createApp } from './app.js';
import { openapi } from './openapi.js';
import { seedDatabase } from '../prisma/seed.js';
import { COOKIE_NAME, createSession, digest, freshToken, hashPassword } from './services/auth.js';
import { authConfig } from './config.js';

const testDir = mkdtempSync(join(tmpdir(), 'impossible-shop-api-'));
const testUrl = `file:${join(testDir, 'test.db').replaceAll('\\', '/')}`;
const serverDir = dirname(dirname(fileURLToPath(import.meta.url)));
let db: Database;
let app: Awaited<ReturnType<typeof createApp>>;
const testIdentities: Record<string, { cookie: string; csrf: string }> = {};
const user = (id: string) => ({ cookie: testIdentities[id]?.cookie ?? '', 'x-csrf-token': testIdentities[id]?.csrf ?? '' });

beforeAll(async () => {
  writeFileSync(join(testDir, 'test.db'), '');
  execFileSync(process.execPath, [resolve(serverDir, 'node_modules/prisma/build/index.js'), 'migrate', 'deploy', '--config', 'prisma/sqlite.config.ts'], {
    cwd: serverDir, env: { ...process.env, DATABASE_URL: testUrl }, stdio: 'pipe',
  });
  db = createDatabase(testUrl);
  await seedDatabase(db);
  // Test-only mapping in an isolated temporary database. Development demo users
  // remain credentialless and cannot authenticate in the running API.
  for (const id of ['nova', 'lumi', 'orion', 'admin']) {
    await db.user.update({ where: { id }, data: { kind: 'REGISTERED' } });
    await db.userCredential.create({ data: { userId: id, username: `${id}test`, email: `${id}@example.test`, passwordHash: await hashPassword(freshToken()), emailVerifiedAt: new Date() } });
    await db.userProfile.create({ data: { userId: id, displayName: id } });
    await db.userPreference.create({ data: { userId: id } });
    const issued = await createSession(db, id, authConfig());
    const csrf = freshToken();
    await db.session.update({ where: { id: issued.session.id }, data: { csrfHash: digest(csrf) } });
    testIdentities[id] = { cookie: `${COOKIE_NAME}=${issued.rawToken}`, csrf };
  }
  app = await createApp(db);
  await app.ready();
}, 60_000);
afterAll(async () => {
  await app?.close(); await db?.$disconnect();
  if (!testDir.startsWith(join(tmpdir(), 'impossible-shop-api-'))) throw new Error('Unsafe test cleanup target');
  rmSync(testDir, { recursive: true, force: true });
});

describe('isolated SQLite API', () => {
  it('seeds 4 markets, 20 unique products and 4 demo wallets without duplication', async () => {
    await seedDatabase(db);
    expect(await db.market.count()).toBe(4);
    expect(await db.product.count()).toBe(20);
    expect(await db.user.count()).toBe(4);
    expect(await db.walletTransaction.count({ where: { kind: 'SEED_GRANT' } })).toBe(4);
    expect((await app.inject('/products?limit=100')).json().meta.total).toBe(20);
  });

  it('shows public creator profiles without leaking private ones', async () => {
    expect((await app.inject('/creators/nova')).json().data.statistics.created).toBeGreaterThan(0);
    await db.userProfile.update({ where: { userId: 'nova' }, data: { visibility: 'PRIVATE' } });
    expect((await app.inject('/creators/nova')).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: '/creators/nova', headers: user('nova') })).statusCode).toBe(200);
    await db.userProfile.update({ where: { userId: 'nova' }, data: { visibility: 'PUBLIC' } });
  });

  it('supports own like state, owner price changes, and audited Admin listing removal', async () => {
    const created = await app.inject({ method: 'POST', url: '/admin/products', headers: user('admin'), payload: { name: 'Integration Relic', description: 'A collectible for API integration checks.', marketId: 'fantasy', creatorId: 'nova', rarity: 'Rare', image: '/assets/placeholders/fantasy.svg' } });
    expect(created.statusCode).toBe(201);
    const id: string = created.json().data.id;
    expect((await app.inject({ method: 'PUT', url: `/products/${id}/like`, headers: user('nova') })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/me/likes', headers: user('nova') })).json().data.some((row: { productId: string }) => row.productId === id)).toBe(true);
    expect((await app.inject({ method: 'POST', url: `/products/${id}/listing`, headers: user('nova'), payload: { price: 50 } })).statusCode).toBe(201);
    expect((await app.inject({ method: 'POST', url: `/products/${id}/listing`, headers: user('nova'), payload: { price: 60 } })).json().data.price).toBe(60);
    expect((await app.inject({ method: 'DELETE', url: `/admin/products/${id}/listing`, headers: user('lumi') })).statusCode).toBe(403);
    expect((await app.inject({ method: 'DELETE', url: `/admin/products/${id}/listing`, headers: user('admin') })).statusCode).toBe(200);
    expect(await db.adminAuditLog.count({ where: { action: 'REMOVE_LISTING', targetId: id } })).toBe(1);
    expect((await app.inject({ method: 'DELETE', url: `/admin/products/${id}`, headers: user('admin') })).statusCode).toBe(200);
    expect((await app.inject(`/products/${id}`)).statusCode).toBe(404);
    expect((await app.inject(`/products/${id}/ownership`)).statusCode).toBe(404);
    expect((await app.inject(`/products/${id}/reviews`)).statusCode).toBe(404);
    expect((await app.inject({ method: 'PUT', url: `/products/${id}/like`, headers: user('nova') })).statusCode).toBe(404);
    expect((await app.inject({ method: 'PUT', url: `/products/${id}/review`, headers: user('nova'), payload: { rating: 5, text: 'Archived' } })).statusCode).toBe(404);
  });

  it('validates input, limits body and never exposes stack traces', async () => {
    const invalid = await app.inject({ method: 'POST', url: '/products/OVL-001/listing', headers: user('nova'), payload: { price: -1, ownerId: 'lumi' } });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.json().error.code).toBe('VALIDATION_ERROR');
    const large = await app.inject({ method: 'POST', url: '/submissions', headers: user('nova'), payload: { name: 'x'.repeat(17000) } });
    expect(large.statusCode).toBe(413);
    expect(JSON.stringify(large.json())).not.toContain('stack');
    expect((await app.inject('/products?page=0')).statusCode).toBe(400);
  });

  it('requires authenticated admin for management and supports market/product CRUD', async () => {
    expect((await app.inject({ method: 'POST', url: '/admin/markets', headers: user('nova'), payload: {} })).statusCode).toBe(403);
    const market = { id: 'dream', name: 'Dream Market', shortName: 'Dream', tagline: 'Dream worlds', description: 'Dream world objects.', symbol: '✧', tone: 'violet' };
    expect((await app.inject({ method: 'POST', url: '/admin/markets', headers: user('admin'), payload: market })).statusCode).toBe(201);
    expect((await app.inject({ method: 'PATCH', url: '/admin/markets/dream', headers: user('admin'), payload: { tagline: 'Revised dream worlds' } })).json().data.tagline).toBe('Revised dream worlds');
    const created = await app.inject({ method: 'POST', url: '/admin/products', headers: user('admin'), payload: { name: 'Dream Key', description: 'A key for an unreal door.', marketId: 'dream', creatorId: 'nova', rarity: 'Rare', image: '/assets/placeholders/fantasy.svg' } });
    expect(created.statusCode).toBe(201);
    const id = created.json().data.id as string;
    expect((await app.inject({ method: 'PATCH', url: `/admin/products/${id}`, headers: user('admin'), payload: { name: 'Silver Dream Key' } })).json().data.name).toBe('Silver Dream Key');
    expect((await app.inject({ method: 'DELETE', url: `/admin/products/${id}`, headers: user('admin') })).statusCode).toBe(200);
    expect((await app.inject(`/products?q=Silver%20Dream%20Key`)).json().meta.total).toBe(0);
    expect((await app.inject({ method: 'DELETE', url: '/admin/markets/dream', headers: user('admin') })).statusCode).toBe(409);
  });

  it('enforces sale rules and transfers exactly one owner with balanced ledger', async () => {
    const first = 'OVL-001';
    const noSale = await app.inject({ method: 'POST', url: '/products/OVL-004/purchase', headers: user('lumi'), payload: {} });
    expect(noSale.statusCode).toBe(409);
    expect((await app.inject({ method: 'POST', url: `/products/${first}/purchase`, headers: user('nova'), payload: {} })).json().error.code).toBe('SELF_PURCHASE');
    const bought = await app.inject({ method: 'POST', url: `/products/${first}/purchase`, headers: user('lumi'), payload: {} });
    expect(bought.statusCode).toBe(201);
    expect(bought.json().data.buyerBalance).toBe(9240);
    expect(bought.json().data.sellerBalance).toBe(10760);
    expect((await db.product.findUniqueOrThrow({ where: { id: first } })).ownerId).toBe('lumi');
    expect((await db.listing.findUniqueOrThrow({ where: { productId: first } })).status).toBe('SOLD');
    expect(await db.walletTransaction.count({ where: { purchaseId: bought.json().data.purchase.id } })).toBe(2);
    expect(await db.ownershipEvent.count({ where: { purchaseId: bought.json().data.purchase.id } })).toBe(1);
    expect((await app.inject({ method: 'POST', url: `/products/${first}/purchase`, headers: user('orion'), payload: {} })).statusCode).toBe(409);
    expect((await app.inject({ method: 'POST', url: `/products/${first}/listing`, headers: user('nova'), payload: { price: 100 } })).statusCode).toBe(403);
    expect((await app.inject({ method: 'POST', url: `/products/${first}/listing`, headers: user('lumi'), payload: { price: 800 } })).statusCode).toBe(201);
    expect((await app.inject({ method: 'DELETE', url: `/products/${first}/listing`, headers: user('lumi') })).statusCode).toBe(200);
  });

  it('rejects insufficient balance without changing listing, owner or balances', async () => {
    const id = 'OVL-004';
    await app.inject({ method: 'POST', url: `/products/${id}/listing`, headers: user('nova'), payload: { price: 999999 } });
    const before = await db.wallet.findUniqueOrThrow({ where: { userId: 'lumi' } });
    const result = await app.inject({ method: 'POST', url: `/products/${id}/purchase`, headers: user('lumi'), payload: {} });
    expect(result.json().error.code).toBe('INSUFFICIENT_BALANCE');
    expect((await db.wallet.findUniqueOrThrow({ where: { userId: 'lumi' } })).balance).toBe(before.balance);
    expect((await db.listing.findUniqueOrThrow({ where: { productId: id } })).status).toBe('ACTIVE');
    expect((await db.product.findUniqueOrThrow({ where: { id } })).ownerId).toBe('nova');
    expect(await db.purchase.count({ where: { productId: id } })).toBe(0);
  });

  it('rejects seller wallet overflow before changing ownership or ledger', async () => {
    const productId = 'OVL-004';
    const original = await db.wallet.findUniqueOrThrow({ where: { userId: 'nova' } });
    const ledgerBefore = await db.walletTransaction.count();
    await db.wallet.update({ where: { userId: 'nova' }, data: { balance: 2_147_483_647 } });
    try {
      await app.inject({ method: 'DELETE', url: `/products/${productId}/listing`, headers: user('nova') });
      expect((await app.inject({ method: 'POST', url: `/products/${productId}/listing`, headers: user('nova'), payload: { price: 1 } })).statusCode).toBe(201);
      const response = await app.inject({ method: 'POST', url: `/products/${productId}/purchase`, headers: user('lumi'), payload: {} });
      expect(response.statusCode).toBe(409);
      expect(response.json().error.code).toBe('BALANCE_LIMIT');
      expect((await db.product.findUniqueOrThrow({ where: { id: productId } })).ownerId).toBe('nova');
      expect((await db.listing.findUniqueOrThrow({ where: { productId } })).status).toBe('ACTIVE');
      expect(await db.walletTransaction.count()).toBe(ledgerBefore);
    } finally {
      await db.wallet.update({ where: { userId: 'nova' }, data: { balance: original.balance } });
    }
  });

  it('allows only one concurrent buyer and preserves total DC', async () => {
    const before = (await db.wallet.findMany()).reduce((sum, wallet) => sum + wallet.balance, 0);
    const results = await Promise.all(['nova', 'lumi'].map((id) => app.inject({ method: 'POST', url: '/products/OVL-003/purchase', headers: user(id), payload: {} })));
    expect(results.filter((result) => result.statusCode === 201)).toHaveLength(1);
    expect(results.filter((result) => result.statusCode !== 201)).toHaveLength(1);
    expect(await db.purchase.count({ where: { productId: 'OVL-003' } })).toBe(1);
    expect((await db.wallet.findMany()).reduce((sum, wallet) => sum + wallet.balance, 0)).toBe(before);
  });

  it('rolls back all purchase writes when ledger insertion fails', async () => {
    await db.$executeRawUnsafe('CREATE TRIGGER fail_ledger BEFORE INSERT ON WalletTransaction WHEN NEW.kind = \'PURCHASE_DEBIT\' BEGIN SELECT RAISE(ABORT, \'injected failure\'); END');
    const before = await db.wallet.findMany({ orderBy: { userId: 'asc' } });
    const result = await app.inject({ method: 'POST', url: '/products/OVL-002/purchase', headers: user('orion'), payload: {} });
    expect(result.statusCode).toBeGreaterThanOrEqual(400);
    expect(result.json().error.code).toBeTruthy();
    expect(JSON.stringify(result.json())).not.toContain('injected failure');
    expect(await db.wallet.findMany({ orderBy: { userId: 'asc' } })).toEqual(before);
    expect((await db.product.findUniqueOrThrow({ where: { id: 'OVL-002' } })).ownerId).toBe('lumi');
    expect((await db.listing.findUniqueOrThrow({ where: { productId: 'OVL-002' } })).status).toBe('ACTIVE');
    expect(await db.purchase.count({ where: { productId: 'OVL-002' } })).toBe(0);
    await db.$executeRawUnsafe('DROP TRIGGER fail_ledger');
  });

  it('approves submission once into unlisted collection and rejects others', async () => {
    const submitted = await app.inject({ method: 'POST', url: '/submissions', headers: user('nova'), payload: { name: 'Cloud Lantern', marketId: 'fantasy', description: 'A lantern woven from quiet clouds.', abilities: 'Gentle rain', notes: '' } });
    expect(submitted.statusCode).toBe(201);
    const id = submitted.json().data.id as string;
    expect((await app.inject({ method: 'POST', url: `/admin/submissions/${id}/approve`, headers: user('nova') })).statusCode).toBe(403);
    const approved = await app.inject({ method: 'POST', url: `/admin/submissions/${id}/approve`, headers: user('admin') });
    expect(approved.statusCode).toBe(200);
    const productId = approved.json().data.productId as string;
    expect((await db.product.findUniqueOrThrow({ where: { id: productId } })).ownerId).toBe('nova');
    expect(await db.listing.findUnique({ where: { productId } })).toBeNull();
    expect(await db.ownershipEvent.count({ where: { productId } })).toBe(1);
    expect((await app.inject({ method: 'POST', url: `/admin/submissions/${id}/approve`, headers: user('admin') })).statusCode).toBe(409);
    expect(await db.product.count({ where: { id: productId } })).toBe(1);
    const second = await app.inject({ method: 'POST', url: '/submissions', headers: user('lumi'), payload: { name: 'Ash Mirror', marketId: 'space', description: 'A mirror that reflects starlight.', abilities: 'Shows distant suns' } });
    expect((await app.inject({ method: 'POST', url: `/admin/submissions/${second.json().data.id}/reject`, headers: user('admin') })).json().data.status).toBe('REJECTED');
  });

  it('persists wishlist, likes, reviews, follows and reports', async () => {
    expect((await app.inject({ method: 'PUT', url: '/me/wishlist/OVL-005', headers: user('nova') })).statusCode).toBe(200);
    expect((await app.inject({ method: 'PUT', url: '/products/OVL-005/like', headers: user('nova') })).statusCode).toBe(200);
    expect((await app.inject({ method: 'PUT', url: '/products/OVL-005/review', headers: user('nova'), payload: { rating: 5, text: 'Wonderful artifact' } })).statusCode).toBe(200);
    expect((await app.inject({ method: 'PUT', url: '/creators/lumi/follow', headers: user('nova') })).statusCode).toBe(200);
    expect((await app.inject({ method: 'POST', url: '/products/OVL-005/reports', headers: user('nova'), payload: { reason: 'The story needs a clearer description.' } })).statusCode).toBe(201);
    expect(await db.wishlist.count({ where: { productId: 'OVL-005', userId: 'nova' } })).toBe(1);
    expect((await app.inject('/rankings?limit=1')).statusCode).toBe(200);
    const report = await db.report.findFirstOrThrow({ where: { productId: 'OVL-005', reporterId: 'nova' } });
    expect((await app.inject({ method: 'POST', url: `/admin/reports/${report.id}/resolve`, headers: user('admin') })).json().data.status).toBe('RESOLVED');
    expect((await app.inject({ method: 'DELETE', url: '/me/wishlist/OVL-005', headers: user('nova') })).statusCode).toBe(200);
    expect((await app.inject({ method: 'DELETE', url: '/products/OVL-005/like', headers: user('nova') })).statusCode).toBe(200);
    expect((await app.inject({ method: 'DELETE', url: '/products/OVL-005/review', headers: user('nova') })).statusCode).toBe(200);
    expect((await app.inject({ method: 'DELETE', url: '/creators/lumi/follow', headers: user('nova') })).statusCode).toBe(200);
  });

  it('enforces database check constraints', async () => {
    await expect(db.wallet.update({ where: { userId: 'nova' }, data: { balance: -1 } })).rejects.toThrow();
    await expect(db.review.create({ data: { userId: 'nova', productId: 'OVL-020', rating: 6, text: 'invalid' } })).rejects.toThrow();
  });

  it('does not trust role or user headers', async () => {
    const source = (await import('node:fs')).readFileSync(resolve(serverDir, 'src/app.ts'), 'utf8');
    const routeMatches = [...source.matchAll(/app\.(get|post|put|patch|delete)\('([^']+)'/g)];
    const routes = routeMatches.map((match) => `${match[1]} ${match[2]?.replace(/:([A-Za-z]+)/g, '{$1}')}`);
    const documented = Object.entries(openapi.paths).flatMap(([path, operations]) => Object.keys(operations).map((method) => `${method} ${path}`));
    for (const route of routes) expect(documented).toContain(route);
    const spoofed = await app.inject({ method: 'GET', url: '/admin/overview', headers: { ...user('nova'), 'x-demo-role': 'ADMIN' } });
    expect(spoofed.statusCode).toBe(403);
    const headerOnly = await app.inject({ method: 'GET', url: '/me/wallet', headers: { 'x-demo-user-id': 'admin' } });
    expect(headerOnly.statusCode).toBe(401);
    expect((await app.inject('/openapi.json')).json().openapi).toBe('3.1.0');
  });

  it('rejects non-local clients', async () => {
    const response = await app.inject({ method: 'GET', url: '/health', remoteAddress: '10.0.0.5' });
    expect(response.statusCode).toBe(403);
    expect(response.json().error.code).toBe('LOCAL_ONLY');
  });

  it('rate limits repeated requests', async () => {
    let limited = false;
    const statuses: Record<number, number> = {};
    for (let attempt = 0; attempt < 130; attempt++) {
      const response = await app.inject('/health');
      statuses[response.statusCode] = (statuses[response.statusCode] ?? 0) + 1;
      if (response.statusCode === 429) {
        expect(response.json().error.code).toBe('RATE_LIMITED');
        limited = true;
        break;
      }
    }
    expect(limited, JSON.stringify(statuses)).toBe(true);
  });
});
