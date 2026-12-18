// Real PostgreSQL integration exercise. It leaves archived/suspended QA records for audit.
// It never changes the imported catalog or users. Run only after exact cutover verification.
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { createDatabase } from '../dist/src/db.js';
import { createApp } from '../dist/src/app.js';
import { assertDatabaseWriteAuthorized } from './database-write-guard.mjs';

if (!process.argv.includes('--write-qa-data')) throw new Error('Pass --write-qa-data to acknowledge isolated QA records will remain in Supabase');
assertDatabaseWriteAuthorized('integration-write', 'runtime');

const runId = randomBytes(5).toString('hex');
const db = createDatabase();
const userIds = [];
const productIds = [];
let app;
let stage = 'connect';
let checks = 0;
const check = (condition, message) => { assert.ok(condition, message); checks++; };
const authHeaders = (user, key) => ({ cookie: user.cookie, 'x-csrf-token': user.csrf, ...(key ? { 'idempotency-key': key } : {}) });
const expectStatus = (response, status, action) => { check(response.statusCode === status, `${action}: HTTP ${response.statusCode}, expected ${status}`); return response.json().data; };

async function register(label) {
  const username = `qa${runId}${label}`;
  const password = `Qa${randomBytes(20).toString('hex')}9!`;
  const response = await app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { username, email: `${username}@example.test`, password, displayName: `QA ${label}` } });
  const data = expectStatus(response, 201, `register ${label}`);
  userIds.push(data.id);
  const setCookie = response.headers['set-cookie'];
  const cookie = (Array.isArray(setCookie) ? setCookie[0] : setCookie)?.split(';')[0];
  check(Boolean(cookie), `register ${label} cookie`);
  const csrf = expectStatus(await app.inject({ method: 'GET', url: '/api/v1/auth/csrf', headers: { cookie } }), 200, `csrf ${label}`).csrfToken;
  return { id: data.id, username, password, cookie, csrf };
}

let failure;
try {
  await db.$connect();
  app = await createApp(db, { mail: { async send() {} } });
  await app.ready();
  stage = 'register and login';
  const seller = await register('seller');
  const buyerA = await register('buyera');
  const buyerB = await register('buyerb');
  const admin = await register('admin');
  check(expectStatus(await app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { cookie: seller.cookie } }), 200, 'auth me').id === seller.id, 'session identity');
  expectStatus(await app.inject({ method: 'PATCH', url: '/api/v1/users/me', headers: authHeaders(seller), payload: { bio: 'Isolated migration QA account' } }), 200, 'profile update');
  await db.user.update({ where: { id: admin.id }, data: { role: 'ADMIN' } });
  check((await app.inject({ method: 'GET', url: '/admin/overview', headers: { cookie: seller.cookie } })).statusCode === 403, 'USER cannot read admin overview');
  expectStatus(await app.inject({ method: 'GET', url: '/admin/overview', headers: { cookie: admin.cookie } }), 200, 'ADMIN overview');

  stage = 'products and social actions';
  const product = expectStatus(await app.inject({ method: 'POST', url: '/admin/products', headers: authHeaders(admin), payload: {
    name: `QA Aurora ${runId}`, description: 'A migration test artifact that is archived after verification.',
    marketId: 'fantasy', creatorId: seller.id, rarity: 'Rare', image: '/assets/placeholders/fantasy.svg',
  } }), 201, 'admin creates QA product');
  productIds.push(product.id);
  expectStatus(await app.inject({ method: 'PUT', url: `/me/wishlist/${product.id}`, headers: authHeaders(buyerA) }), 200, 'wishlist');
  expectStatus(await app.inject({ method: 'PUT', url: `/products/${product.id}/like`, headers: authHeaders(buyerA) }), 200, 'like');
  expectStatus(await app.inject({ method: 'PUT', url: `/products/${product.id}/review`, headers: authHeaders(buyerA), payload: { rating: 5, text: 'QA migration review' } }), 200, 'review');
  expectStatus(await app.inject({ method: 'PUT', url: `/creators/${seller.id}/follow`, headers: authHeaders(buyerA) }), 200, 'follow');
  const report = expectStatus(await app.inject({ method: 'POST', url: `/products/${product.id}/reports`, headers: authHeaders(buyerB), payload: { reason: 'QA report for migration verification' } }), 201, 'report');
  expectStatus(await app.inject({ method: 'POST', url: `/admin/reports/${report.id}/resolve`, headers: authHeaders(admin) }), 200, 'moderation');
  const submission = expectStatus(await app.inject({ method: 'POST', url: '/submissions', headers: authHeaders(seller), payload: {
    name: `QA Moon ${runId}`, marketId: 'space', description: 'A separate submission for migration verification.', abilities: 'Reflects distant moons', notes: '',
  } }), 201, 'submission');
  const approved = expectStatus(await app.inject({ method: 'POST', url: `/admin/submissions/${submission.id}/approve`, headers: authHeaders(admin) }), 200, 'approve submission');
  productIds.push(approved.productId);
  check((await db.product.findUniqueOrThrow({ where: { id: approved.productId } })).ownerId === seller.id, 'approved product owner');
  check((await db.listing.findUnique({ where: { productId: approved.productId } })) === null, 'approved product unlisted');

  stage = 'concurrent purchase';
  expectStatus(await app.inject({ method: 'POST', url: `/api/v1/products/${product.id}/listing`, headers: authHeaders(seller), payload: { price: 100 } }), 201, 'list QA product');
  const offers = await Promise.all([buyerA, buyerB].map((buyer) => app.inject({ method: 'POST', url: `/api/v1/products/${product.id}/purchase`, headers: authHeaders(buyer), payload: {} })));
  check(offers.filter((response) => response.statusCode === 201).length === 1, 'exactly one concurrent buyer succeeds');
  check(offers.filter((response) => response.statusCode === 409).length === 1, 'other concurrent buyer gets conflict');
  const winningBuyer = offers[0].statusCode === 201 ? buyerA : buyerB;
  const losingBuyer = offers[0].statusCode === 201 ? buyerB : buyerA;
  check((await db.product.findUniqueOrThrow({ where: { id: product.id } })).ownerId === winningBuyer.id, 'single owner transferred');
  check((await db.purchase.count({ where: { productId: product.id } })) === 1, 'one purchase row');
  check((await db.ownershipEvent.count({ where: { productId: product.id } })) === 2, 'initial and purchase ownership history');
  check((await db.wallet.findUniqueOrThrow({ where: { userId: seller.id } })).balance === 10100, 'seller credited');
  check((await db.wallet.findUniqueOrThrow({ where: { userId: winningBuyer.id } })).balance === 9900, 'buyer debited');

  stage = 'admin DC idempotency and concurrency';
  const adjustmentUrl = `/api/v1/admin/users/${losingBuyer.id}/wallet/adjustments`;
  const reward = { type: 'ADMIN_REWARD', amount: 17, reason: 'Isolated migration QA reward' };
  const key = `qa-${runId}-${randomUUID()}`;
  const first = expectStatus(await app.inject({ method: 'POST', url: adjustmentUrl, headers: authHeaders(admin, key), payload: reward }), 201, 'admin reward');
  const replay = expectStatus(await app.inject({ method: 'POST', url: adjustmentUrl, headers: authHeaders(admin, key), payload: reward }), 200, 'idempotent replay');
  check(first.transactionId === replay.transactionId && replay.replayed, 'one adjustment for duplicate key');
  check((await app.inject({ method: 'POST', url: adjustmentUrl, headers: authHeaders(seller, `qa-${runId}-${randomUUID()}`), payload: reward })).statusCode === 403, 'USER cannot adjust DC');
  const concurrent = await Promise.all(Array.from({ length: 4 }, () => app.inject({ method: 'POST', url: adjustmentUrl, headers: authHeaders(admin, `qa-${runId}-${randomUUID()}`), payload: { type: 'ADMIN_CREDIT_ADJUSTMENT', amount: 3, reason: 'Concurrent migration QA credit' } })));
  check(concurrent.every((response) => response.statusCode === 201), 'four concurrent adjustments succeed');
  check((await db.wallet.findUniqueOrThrow({ where: { userId: losingBuyer.id } })).balance === 10029, 'concurrent balance exact');
  check((await db.adminAuditLog.count({ where: { action: 'ADJUST_WALLET', targetId: losingBuyer.id } })) === 5, 'five Admin audit records');
  check((await app.inject({ method: 'POST', url: adjustmentUrl, headers: authHeaders(admin, `qa-${runId}-${randomUUID()}`), payload: { type: 'ADMIN_DEBIT_ADJUSTMENT', amount: 20000, reason: 'Reject negative QA balance' } })).statusCode === 409, 'negative balance rejected');

  stage = 'transaction rollback and logout';
  const before = (await db.wallet.findUniqueOrThrow({ where: { userId: losingBuyer.id } })).balance;
  const existing = await db.walletTransaction.findFirstOrThrow({ where: { walletUserId: losingBuyer.id } });
  await db.$transaction(async (tx) => {
    await tx.wallet.update({ where: { userId: losingBuyer.id }, data: { balance: { increment: 9 } } });
    await tx.walletTransaction.create({ data: { id: existing.id, walletUserId: losingBuyer.id, delta: 9, balanceAfter: before + 9, kind: 'ADMIN_REWARD' } });
  }).then(() => { throw new Error('Forced duplicate transaction unexpectedly committed'); }, () => {});
  check((await db.wallet.findUniqueOrThrow({ where: { userId: losingBuyer.id } })).balance === before, 'failed ledger write rolled back wallet');
  expectStatus(await app.inject({ method: 'POST', url: '/api/v1/auth/logout', headers: authHeaders(seller), payload: {} }), 200, 'logout');
  check((await app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { cookie: seller.cookie } })).statusCode === 401, 'logout revokes session');
  expectStatus(await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { identifier: seller.username, password: seller.password } }), 200, 'login after logout');
  const qaTotal = (await db.wallet.findMany({ where: { userId: { in: userIds } } })).reduce((sum, wallet) => sum + wallet.balance, 0);
  check(qaTotal === 40029, 'QA wallet total reflects only Admin grants');
  console.log(JSON.stringify({ status: 'PASS', runId, checks, qaUsers: userIds.length, qaProducts: productIds.length, concurrentPurchaseWinners: 1, concurrentAdjustments: 4, rollback: 'pass' }));
} catch (error) {
  failure = error;
  console.error(JSON.stringify({ status: 'FAIL', stage, checks, reason: error instanceof Error ? error.message.split('\n')[0] : 'unknown' }));
  process.exitCode = 1;
} finally {
  try {
    if (productIds.length) {
      await db.listing.updateMany({ where: { productId: { in: productIds }, status: 'ACTIVE' }, data: { status: 'CANCELLED' } });
      await db.product.updateMany({ where: { id: { in: productIds } }, data: { status: 'ARCHIVED' } });
    }
    if (userIds.length) {
      await db.session.updateMany({ where: { userId: { in: userIds }, revokedAt: null }, data: { revokedAt: new Date() } });
      await db.user.updateMany({ where: { id: { in: userIds } }, data: { status: 'SUSPENDED', role: 'USER' } });
    }
    console.log(JSON.stringify({ qaRecordsRetainedForAudit: true, qaAccountsSuspended: userIds.length, qaProductsArchived: productIds.length }));
  } catch {
    console.error(JSON.stringify({ status: 'FAIL', stage: 'qa cleanup', runId }));
    process.exitCode = 1;
  }
  await app?.close();
  await db.$disconnect();
}
