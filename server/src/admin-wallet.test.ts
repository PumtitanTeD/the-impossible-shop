import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { createDatabase, type SqliteDatabase as Database } from './sqlite-db.js';
import { seedDatabase } from '../prisma/seed.js';

const serverDir = dirname(dirname(fileURLToPath(import.meta.url)));
const testDir = mkdtempSync(join(tmpdir(), 'impossible-shop-admin-dc-'));
const testUrl = `file:${join(testDir, 'wallet.db').replaceAll('\\', '/')}`;
const password = 'WalletDemoPassword123!';
let db: Database;
let app: Awaited<ReturnType<typeof createApp>>;
type Client = { id: string; cookie: string; csrf: string };
let admin: Client;
let moderator: Client;
let member: Client;
const verificationLinks: Record<string, string> = {};

function headers(client: Client, key?: string) {
  return { cookie: client.cookie, 'x-csrf-token': client.csrf, ...(key ? { 'idempotency-key': key } : {}) };
}
async function register(username: string): Promise<Client> {
  const response = await app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { username, email: `${username}@example.test`, password } });
  expect(response.statusCode).toBe(201);
  const setCookie = response.headers['set-cookie'];
  const cookie = (Array.isArray(setCookie) ? setCookie[0] : setCookie)?.split(';')[0];
  expect(cookie).toBeTruthy();
  const csrfResponse = await app.inject({ method: 'GET', url: '/api/v1/auth/csrf', headers: { cookie } });
  expect(csrfResponse.statusCode).toBe(200);
  const token = new URL(verificationLinks[`${username}@example.test`]!).hash.replace(/^#token=/, '');
  const verified = await app.inject({ method: 'POST', url: '/api/v1/auth/verify-email', payload: { token } });
  expect(verified.statusCode).toBe(200);
  return { id: response.json().data.id, cookie: cookie!, csrf: csrfResponse.json().data.csrfToken };
}
async function adjust(client: Client, targetId: string, key: string, body: Record<string, unknown>) {
  return app.inject({ method: 'POST', url: `/api/v1/admin/users/${targetId}/wallet/adjustments`, headers: headers(client, key), payload: body });
}
const balance = async (id: string) => (await db.wallet.findUniqueOrThrow({ where: { userId: id } })).balance;

beforeAll(async () => {
  writeFileSync(join(testDir, 'wallet.db'), '');
  execFileSync(process.execPath, [resolve(serverDir, 'node_modules/prisma/build/index.js'), 'migrate', 'deploy', '--config', 'prisma/sqlite.config.ts'], {
    cwd: serverDir, env: { ...process.env, DATABASE_URL: testUrl }, stdio: 'pipe',
  });
  db = createDatabase(testUrl);
  await seedDatabase(db);
  app = await createApp(db, { mail: { async send(_kind, email, link) { verificationLinks[email] = link; } } });
  await app.ready();
  admin = await register('dcadmin');
  moderator = await register('dcmoderator');
  member = await register('dcmember');
  // Isolated test setup: roles are assigned as if by the local bootstrap/admin API.
  await db.user.update({ where: { id: admin.id }, data: { role: 'ADMIN' } });
  await db.user.update({ where: { id: moderator.id }, data: { role: 'MODERATOR' } });
}, 60_000);

afterAll(async () => {
  await app?.close(); await db?.$disconnect();
  if (!testDir.startsWith(join(tmpdir(), 'impossible-shop-admin-dc-'))) throw new Error('Unsafe test cleanup target');
  rmSync(testDir, { recursive: true, force: true });
});

describe('admin Dream Coin management', () => {
  it('credits and debits an active wallet with complete ledger and audit records', async () => {
    const reward = await adjust(admin, member.id, 'reward-000000000001', { type: 'ADMIN_REWARD', amount: 200, reason: 'Weekly creative reward', referenceId: 'event-100' });
    expect(reward.statusCode).toBe(201);
    expect(reward.json().data).toMatchObject({ targetUserId: member.id, adminActorId: admin.id, amount: 200, balanceBefore: 10000, balanceAfter: 10200, reason: 'Weekly creative reward', referenceId: 'event-100', replayed: false });
    const debit = await adjust(admin, member.id, 'debit-0000000000001', { type: 'ADMIN_DEBIT_ADJUSTMENT', amount: 50, reason: 'Correct duplicate award', referenceId: reward.json().data.transactionId });
    expect(debit.statusCode).toBe(201);
    expect(debit.json().data).toMatchObject({ amount: 50, balanceBefore: 10200, balanceAfter: 10150 });
    expect(await balance(member.id)).toBe(10150);
    const ledger = await db.walletTransaction.findUniqueOrThrow({ where: { id: debit.json().data.transactionId } });
    expect(ledger.delta).toBe(-50);
    expect(ledger.adminActorId).toBe(admin.id);
    expect(ledger.reason).toBe('Correct duplicate award');
    expect(ledger.idempotencyKeyHash).toMatch(/^[a-f0-9]{64}$/);
    expect(ledger.idempotencyKeyHash).not.toBe('debit-0000000000001');
    const audit = await db.adminAuditLog.findFirstOrThrow({ where: { action: 'ADJUST_WALLET', targetId: member.id }, orderBy: { createdAt: 'desc' } });
    expect(audit.adminId).toBe(admin.id);
    expect(audit.details).toContain(debit.json().data.transactionId);
  });

  it('denies USER and MODERATOR, ignores spoofed admin headers and protects reads', async () => {
    const body = { type: 'ADMIN_COMPENSATION', amount: 10, reason: 'Compensation for outage' };
    for (const actor of [member, moderator]) {
      const response = await app.inject({ method: 'POST', url: `/api/v1/admin/users/${member.id}/wallet/adjustments`, headers: { ...headers(actor, randomUUID()), 'x-demo-user-id': admin.id, 'x-demo-role': 'ADMIN' }, payload: { ...body, adminActorId: admin.id } });
      expect(response.statusCode).toBe(403);
      expect((await app.inject({ method: 'GET', url: `/api/v1/admin/users/${member.id}/wallet`, headers: { cookie: actor.cookie } })).statusCode).toBe(403);
      expect((await app.inject({ method: 'GET', url: '/api/v1/admin/wallet/adjustments', headers: { cookie: actor.cookie } })).statusCode).toBe(403);
    }
    expect((await app.inject({ method: 'GET', url: `/api/v1/admin/users/${member.id}/wallet`, headers: { cookie: admin.cookie } })).json().data.balance).toBe(10150);
  });

  it('validates amount, reason, header and request fields without changing balance', async () => {
    const before = await balance(member.id);
    const base = { type: 'ADMIN_REWARD', amount: 1, reason: 'Valid award reason' };
    for (const body of [
      { ...base, amount: 0 }, { ...base, amount: -1 }, { ...base, amount: 1.5 },
      { ...base, amount: '20' }, { ...base, amount: 2_147_483_648 },
      { ...base, reason: ' ' }, { ...base, balanceAfter: 999999 }, { ...base, adminActorId: admin.id },
    ]) {
      expect((await adjust(admin, member.id, randomUUID(), body)).statusCode).toBe(400);
    }
    expect((await adjust(admin, member.id, 'short', base)).statusCode).toBe(400);
    expect((await app.inject({ method: 'POST', url: `/api/v1/admin/users/${member.id}/wallet/adjustments`, headers: headers(admin), payload: base })).statusCode).toBe(400);
    expect((await adjust(admin, 'missing-user', randomUUID(), base)).statusCode).toBe(404);
    expect(await balance(member.id)).toBe(before);
  });

  it('prevents negative balance, overflow and adjustment of restricted accounts', async () => {
    const before = await balance(member.id);
    expect((await adjust(admin, member.id, randomUUID(), { type: 'ADMIN_DEBIT_ADJUSTMENT', amount: before + 1, reason: 'Excessive debit attempt' })).json().error.code).toBe('INSUFFICIENT_BALANCE');
    expect((await adjust(admin, member.id, randomUUID(), { type: 'ADMIN_CREDIT_ADJUSTMENT', amount: 2_147_483_647, reason: 'Overflow credit attempt' })).json().error.code).toBe('BALANCE_LIMIT');
    await db.user.update({ where: { id: member.id }, data: { status: 'SUSPENDED' } });
    expect((await adjust(admin, member.id, randomUUID(), { type: 'ADMIN_COMPENSATION', amount: 5, reason: 'Restricted account test' })).json().error.code).toBe('ACCOUNT_RESTRICTED');
    await db.user.update({ where: { id: member.id }, data: { status: 'ACTIVE' } });
    expect((await adjust(admin, 'nova', randomUUID(), { type: 'ADMIN_REWARD', amount: 5, reason: 'Demo account test' })).json().error.code).toBe('ACCOUNT_RESTRICTED');
    expect(await balance(member.id)).toBe(before);
  });

  it('returns the original transaction for a repeated key and rejects a changed payload', async () => {
    const body = { type: 'ADMIN_COMPENSATION', amount: 30, reason: 'Restore missing demo DC', referenceId: 'issue-88' };
    const key = randomUUID();
    const first = await adjust(admin, member.id, key, body);
    const second = await adjust(admin, member.id, key, body);
    expect(first.statusCode).toBe(201);
    expect(second.statusCode).toBe(200);
    expect(second.json().data.transactionId).toBe(first.json().data.transactionId);
    expect(second.json().data.replayed).toBe(true);
    expect((await adjust(admin, member.id, key, { ...body, amount: 31 })).json().error.code).toBe('IDEMPOTENCY_CONFLICT');
    expect(await db.walletTransaction.count({ where: { id: first.json().data.transactionId } })).toBe(1);
    expect(await db.adminAuditLog.count({ where: { action: 'ADJUST_WALLET', details: { contains: first.json().data.transactionId } } })).toBe(1);
  });

  it('serializes concurrent distinct and repeated adjustments without losing DC', async () => {
    const before = await balance(member.id);
    const requests = Array.from({ length: 8 }, () => adjust(admin, member.id, randomUUID(), { type: 'ADMIN_CREDIT_ADJUSTMENT', amount: 7, reason: 'Concurrent balance check' }));
    const responses = await Promise.all(requests);
    expect(responses.map((response) => response.statusCode)).toEqual(Array(8).fill(201));
    expect(await balance(member.id)).toBe(before + 56);
    const sameKey = randomUUID();
    const repeated = await Promise.all(Array.from({ length: 6 }, () => adjust(admin, member.id, sameKey, { type: 'ADMIN_REWARD', amount: 9, reason: 'Repeated concurrent request' })));
    expect(repeated.every((response) => [200, 201].includes(response.statusCode))).toBe(true);
    expect(new Set(repeated.map((response) => response.json().data.transactionId)).size).toBe(1);
    expect(await balance(member.id)).toBe(before + 65);
  });

  it('rolls back wallet and ledger if audit insertion fails, then permits retry', async () => {
    const before = await balance(member.id);
    const count = await db.walletTransaction.count({ where: { walletUserId: member.id } });
    await db.$executeRawUnsafe("CREATE TRIGGER fail_adjustment_audit BEFORE INSERT ON AdminAuditLog WHEN NEW.action = 'ADJUST_WALLET' BEGIN SELECT RAISE(ABORT, 'injected audit failure'); END");
    const key = randomUUID();
    const body = { type: 'ADMIN_COMPENSATION', amount: 12, reason: 'Rollback behavior check' };
    const failed = await adjust(admin, member.id, key, body);
    expect(failed.statusCode).toBeGreaterThanOrEqual(400);
    expect(await balance(member.id)).toBe(before);
    expect(await db.walletTransaction.count({ where: { walletUserId: member.id } })).toBe(count);
    await db.$executeRawUnsafe('DROP TRIGGER fail_adjustment_audit');
    expect((await adjust(admin, member.id, key, body)).statusCode).toBe(201);
    expect(await balance(member.id)).toBe(before + 12);
  });

  it('searches audit history and protects the append-only ledger', async () => {
    const wallet = await app.inject({ method: 'GET', url: `/api/v1/admin/users/${member.id}/wallet`, headers: { cookie: admin.cookie } });
    expect(wallet.statusCode).toBe(200);
    expect(wallet.json().data.balance).toBe(await balance(member.id));
    const transactions = await app.inject({ method: 'GET', url: `/api/v1/admin/users/${member.id}/wallet/transactions?limit=100`, headers: { cookie: admin.cookie } });
    expect(transactions.statusCode).toBe(200);
    expect(transactions.json().data.some((entry: { kind: string }) => entry.kind === 'INITIAL_GRANT')).toBe(true);
    const query = new URLSearchParams({ userId: member.id, type: 'ADMIN_REWARD', reason: 'Weekly', from: '2026-01-01T00:00:00Z', to: '2099-01-01T00:00:00Z' });
    const search = await app.inject({ method: 'GET', url: `/api/v1/admin/wallet/adjustments?${query}`, headers: { cookie: admin.cookie } });
    expect(search.statusCode).toBe(200);
    expect(search.json().meta.total).toBe(1);
    expect(search.json().data[0].reason).toBe('Weekly creative reward');
    const entryId = search.json().data[0].transactionId as string;
    await expect(db.$executeRawUnsafe('UPDATE WalletTransaction SET delta = 999 WHERE id = ?', entryId)).rejects.toThrow();
    await expect(db.$executeRawUnsafe('DELETE FROM WalletTransaction WHERE id = ?', entryId)).rejects.toThrow();
    expect((await db.walletTransaction.findUniqueOrThrow({ where: { id: entryId } })).delta).toBe(200);
  });

  it('preserves authenticated purchase and ownership transfer after adjustments', async () => {
    const before = await balance(member.id);
    const bought = await app.inject({ method: 'POST', url: '/api/v1/products/OVL-001/purchase', headers: headers(member), payload: {} });
    expect(bought.statusCode).toBe(201);
    expect(await balance(member.id)).toBe(before - 760);
    expect((await db.product.findUniqueOrThrow({ where: { id: 'OVL-001' } })).ownerId).toBe(member.id);
    expect(await db.walletTransaction.count({ where: { walletUserId: member.id, kind: 'PURCHASE_DEBIT' } })).toBe(1);
  });
});
