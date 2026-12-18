import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { createDatabase, type SqliteDatabase as Database } from './sqlite-db.js';
import { seedDatabase } from '../prisma/seed.js';
import type { MailAdapter } from './services/auth.js';

const serverDir = dirname(dirname(fileURLToPath(import.meta.url)));
const testDir = mkdtempSync(join(tmpdir(), 'impossible-shop-auth-'));
const testUrl = `file:${join(testDir, 'auth.db').replaceAll('\\', '/')}`;
const messages: { kind: string; email: string; link: string }[] = [];
const mail: MailAdapter = { async send(kind, email, link) { messages.push({ kind, email, link }); } };
let db: Database;
let app: Awaited<ReturnType<typeof createApp>>;
type Client = { id: string; cookie: string; csrf: string; username: string };
let alice: Client;
let bob: Client;
let curator: Client;
const initialPassword = 'StrongDemoPass123!';

function rawCookie(response: { headers: Record<string, unknown> }): string {
  const value = response.headers['set-cookie'];
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== 'string') throw new Error('Expected session cookie');
  return raw.split(';')[0] ?? '';
}
const tokenFrom = (link: string) => new URL(link).hash.replace(/^#token=/, '');
const headers = (client: Client, csrf = true) => ({ cookie: client.cookie, ...(csrf ? { 'x-csrf-token': client.csrf } : {}) });
async function csrfFor(cookie: string) {
  const response = await app.inject({ method: 'GET', url: '/api/v1/auth/csrf', headers: { cookie } });
  expect(response.statusCode).toBe(200);
  return response.json().data.csrfToken as string;
}
async function register(username: string): Promise<Client> {
  const response = await app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { username, email: `${username}@example.test`, password: initialPassword, displayName: username } });
  expect(response.statusCode).toBe(201);
  expect(response.headers['set-cookie']).toMatch(/HttpOnly/i);
  expect(response.headers['set-cookie']).toMatch(/SameSite=Strict/i);
  const cookie = rawCookie(response);
  return { id: response.json().data.id as string, cookie, csrf: await csrfFor(cookie), username };
}
async function login(identifier: string, password = initialPassword): Promise<Client> {
  const response = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { identifier, password } });
  expect(response.statusCode).toBe(200);
  const cookie = rawCookie(response);
  return { id: response.json().data.id as string, cookie, csrf: await csrfFor(cookie), username: response.json().data.username as string };
}

beforeAll(async () => {
  writeFileSync(join(testDir, 'auth.db'), '');
  execFileSync(process.execPath, [resolve(serverDir, 'node_modules/prisma/build/index.js'), 'migrate', 'deploy', '--config', 'prisma/sqlite.config.ts'], { cwd: serverDir, env: { ...process.env, DATABASE_URL: testUrl }, stdio: 'pipe' });
  db = createDatabase(testUrl);
  await seedDatabase(db);
  app = await createApp(db, { mail });
  await app.ready();
}, 60_000);
afterAll(async () => {
  await app?.close(); await db?.$disconnect();
  if (!testDir.startsWith(join(tmpdir(), 'impossible-shop-auth-'))) throw new Error('Unsafe test cleanup target');
  rmSync(testDir, { recursive: true, force: true });
});

describe('registered accounts and session authorization', () => {
  it('registers once with Argon2id, no unverified wallet grant, hashed session and terminal-only verification link', async () => {
    alice = await register('alice');
    bob = await register('bobuser');
    expect((await db.wallet.findUniqueOrThrow({ where: { userId: alice.id } })).balance).toBe(0);
    expect(await db.walletTransaction.count({ where: { walletUserId: alice.id, kind: 'INITIAL_GRANT' } })).toBe(0);
    const credential = await db.userCredential.findUniqueOrThrow({ where: { userId: alice.id } });
    expect(credential.passwordHash).toMatch(/^\$argon2id\$/);
    expect(credential.passwordHash).not.toContain(initialPassword);
    const session = await db.session.findFirstOrThrow({ where: { userId: alice.id } });
    expect(alice.cookie).not.toContain(session.tokenHash);
    expect(session.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(messages.find((item) => item.email === 'alice@example.test')?.kind).toBe('verify');
    const duplicate = await app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { username: 'alice', email: 'new@example.test', password: initialPassword } });
    expect(duplicate.statusCode).toBe(409);
    expect(await db.wallet.count({ where: { userId: alice.id } })).toBe(1);
    expect(JSON.stringify(duplicate.json())).not.toContain('token');
  });

  it('authenticates by username or email, rejects wrong credentials and brute force', async () => {
    expect((await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { identifier: 'alice', password: 'wrong' } })).json().error.code).toBe('INVALID_CREDENTIALS');
    const byEmail = await login('alice@example.test');
    expect(byEmail.id).toBe(alice.id);
    for (let i = 0; i < 5; i++) await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { identifier: 'unknown@example.test', password: 'wrong' } });
    const locked = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { identifier: 'unknown@example.test', password: 'wrong' } });
    expect(locked.statusCode).toBe(429);
    expect((await app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { cookie: alice.cookie } })).json().data.username).toBe('alice');
  });

  it('keeps private account data private and enforces CSRF and origin checks', async () => {
    const demoUsers = await app.inject('/demo-users');
    expect(demoUsers.statusCode).toBe(200);
    expect(demoUsers.json().data).toHaveLength(4);
    expect(JSON.stringify(demoUsers.json())).not.toContain(alice.id);
    expect(demoUsers.headers['cache-control']).toBe('no-store');
    expect(demoUsers.headers['x-content-type-options']).toBe('nosniff');
    const publicProfile = await app.inject('/api/v1/users/alice');
    expect(publicProfile.statusCode).toBe(200);
    expect(JSON.stringify(publicProfile.json())).not.toContain('alice@example.test');
    expect(JSON.stringify(publicProfile.json())).not.toContain('passwordHash');
    expect((await app.inject({ method: 'GET', url: '/api/v1/users/me/wallet', headers: { cookie: bob.cookie } })).json().data.userId).toBe(bob.id);
    expect((await app.inject({ method: 'GET', url: `/api/v1/admin/users/${alice.id}`, headers: { cookie: bob.cookie } })).statusCode).toBe(403);
    expect((await app.inject({ method: 'POST', url: '/api/v1/products/OVL-001/purchase', headers: headers(bob, false), payload: {} })).json().error.code).toBe('CSRF_INVALID');
    expect((await app.inject({ method: 'POST', url: '/api/v1/products/OVL-001/purchase', headers: { ...headers(bob), origin: 'http://evil.example' }, payload: {} })).json().error.code).toBe('ORIGIN_INVALID');
    expect((await app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { 'x-demo-user-id': 'admin' } })).statusCode).toBe(401);
  });

  it('verifies email and manages profile, visibility, follows and public collection', async () => {
    expect((await app.inject({ method: 'POST', url: '/api/v1/products/OVL-001/purchase', headers: headers(alice), payload: {} })).json().error.code).toBe('EMAIL_VERIFICATION_REQUIRED');
    expect((await app.inject({ method: 'POST', url: '/api/v1/products/OVL-001/listing', headers: headers(alice), payload: { price: 850 } })).json().error.code).toBe('EMAIL_VERIFICATION_REQUIRED');
    await app.inject({ method: 'POST', url: '/api/v1/auth/request-verification', headers: headers(alice), payload: {} });
    const link = messages.find((item) => item.email === 'alice@example.test' && item.kind === 'verify')?.link;
    expect(link).toBeTruthy();
    const token = tokenFrom(link!);
    const verified = await app.inject({ method: 'POST', url: '/api/v1/auth/verify-email', payload: { token } });
    expect(verified.statusCode).toBe(200);
    expect((await app.inject({ method: 'POST', url: '/api/v1/auth/verify-email', payload: { token } })).statusCode).toBe(400);
    const secondToken = tokenFrom(messages.filter(item => item.email === 'alice@example.test' && item.kind === 'verify').at(-1)!.link);
    expect((await app.inject({ method: 'POST', url: '/api/v1/auth/verify-email', payload: { token: secondToken } })).statusCode).toBe(200);
    expect((await db.wallet.findUniqueOrThrow({ where: { userId: alice.id } })).balance).toBe(10000);
    expect(await db.walletTransaction.count({ where: { walletUserId: alice.id, kind: 'INITIAL_GRANT' } })).toBe(1);
    const bobToken = tokenFrom(messages.find(item => item.email === 'bobuser@example.test' && item.kind === 'verify')!.link);
    expect((await app.inject({ method: 'POST', url: '/api/v1/auth/verify-email', payload: { token: bobToken } })).statusCode).toBe(200);
    const updated = await app.inject({ method: 'PATCH', url: '/api/v1/users/me', headers: headers(alice), payload: { username: 'alice_new', displayName: 'Alice North', bio: 'Collector', theme: 'dark', visibility: 'PRIVATE' } });
    expect(updated.statusCode).toBe(200);
    alice.username = 'alice_new';
    expect((await app.inject('/api/v1/users/alice_new')).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: '/api/v1/users/me', headers: { cookie: alice.cookie } })).json().data.credential.email).toBe('alice@example.test');
    expect((await app.inject({ method: 'POST', url: `/api/v1/users/${alice.id}/follow`, headers: headers(bob) })).statusCode).toBe(404);
    expect((await app.inject({ method: 'PUT', url: `/creators/${alice.id}/follow`, headers: headers(bob) })).statusCode).toBe(404);
    expect((await app.inject({ method: 'PATCH', url: '/api/v1/users/me', headers: headers(alice), payload: { visibility: 'PUBLIC' } })).statusCode).toBe(200);
    expect((await app.inject({ method: 'POST', url: `/api/v1/users/${alice.id}/follow`, headers: headers(bob) })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/api/v1/users/me/followers', headers: { cookie: alice.cookie } })).json().data).toHaveLength(1);
  });

  it('rolls back verification and the wallet grant together if ledger insertion fails', async () => {
    const candidate = await register('atomicuser');
    const link = messages.find(item => item.email === 'atomicuser@example.test' && item.kind === 'verify')!.link;
    const token = tokenFrom(link);
    await db.$executeRawUnsafe("CREATE TRIGGER fail_initial_grant BEFORE INSERT ON WalletTransaction WHEN NEW.kind = 'INITIAL_GRANT' BEGIN SELECT RAISE(ABORT, 'injected failure'); END");
    const failed = await app.inject({ method: 'POST', url: '/api/v1/auth/verify-email', payload: { token } });
    expect(failed.statusCode).toBeGreaterThanOrEqual(400);
    expect((await db.userCredential.findUniqueOrThrow({ where: { userId: candidate.id } })).emailVerifiedAt).toBeNull();
    expect((await db.wallet.findUniqueOrThrow({ where: { userId: candidate.id } })).balance).toBe(0);
    expect(await db.walletTransaction.count({ where: { walletUserId: candidate.id, kind: 'INITIAL_GRANT' } })).toBe(0);
    await db.$executeRawUnsafe('DROP TRIGGER fail_initial_grant');
    expect((await app.inject({ method: 'POST', url: '/api/v1/auth/verify-email', payload: { token } })).statusCode).toBe(200);
    expect((await db.wallet.findUniqueOrThrow({ where: { userId: candidate.id } })).balance).toBe(10000);
    await db.product.create({ data: { id: 'TEST-SELLER', name: 'Verification test artifact', description: 'An isolated artifact for seller verification.', marketId: 'fantasy', creatorId: candidate.id, ownerId: candidate.id, rarity: 'Rare', image: '/assets/placeholders/ovl-001.svg' } });
    await db.listing.create({ data: { productId: 'TEST-SELLER', sellerId: candidate.id, price: 50 } });
    await db.userCredential.update({ where: { userId: candidate.id }, data: { emailVerifiedAt: null } });
    expect((await app.inject({ method: 'POST', url: '/api/v1/products/TEST-SELLER/purchase', headers: headers(alice), payload: {} })).json().error.code).toBe('EMAIL_VERIFICATION_REQUIRED');
    expect(await db.purchase.count({ where: { productId: 'TEST-SELLER' } })).toBe(0);
    await db.userCredential.update({ where: { userId: candidate.id }, data: { emailVerifiedAt: new Date() } });
  });

  it('scopes account data to the session and rejects identity or role injection', async () => {
    const aliceSession = (await app.inject({ method: 'GET', url: '/api/v1/auth/sessions', headers: { cookie: alice.cookie } })).json().data[0].id as string;
    const revokeOther = await app.inject({ method: 'DELETE', url: `/api/v1/auth/sessions/${aliceSession}`, headers: headers(bob) });
    expect(revokeOther.statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { cookie: alice.cookie } })).statusCode).toBe(200);
    const spoof = await app.inject({ method: 'PATCH', url: '/api/v1/users/me', headers: headers(bob), payload: { role: 'ADMIN', userId: alice.id, displayName: 'Wrong Owner' } });
    expect(spoof.statusCode).toBe(400);
    expect((await db.user.findUniqueOrThrow({ where: { id: alice.id } })).name).toBe('Alice North');
    expect((await db.user.findUniqueOrThrow({ where: { id: bob.id } })).role).toBe('USER');
    const wallet = await app.inject({ method: 'GET', url: '/api/v1/users/me/wallet', headers: { cookie: bob.cookie, 'x-demo-user-id': alice.id } });
    expect(wallet.json().data.userId).toBe(bob.id);
    const history = await app.inject({ method: 'GET', url: '/api/v1/users/me/transactions', headers: { cookie: bob.cookie } });
    expect(history.json().data.every((entry: { walletUserId: string }) => entry.walletUserId === bob.id)).toBe(true);
    expect((await app.inject('/products?q=%27%20OR%201%3D1--')).json().meta.total).toBe(0);
    expect((await app.inject('/products?page=100001')).statusCode).toBe(400);
  });

  it('transfers DC and ownership for registered buyers, including concurrent purchase and rollback', async () => {
    const bought = await app.inject({ method: 'POST', url: '/api/v1/products/OVL-001/purchase', headers: headers(alice), payload: {} });
    expect(bought.statusCode).toBe(201);
    expect((await db.product.findUniqueOrThrow({ where: { id: 'OVL-001' } })).ownerId).toBe(alice.id);
    expect((await db.wallet.findUniqueOrThrow({ where: { userId: alice.id } })).balance).toBe(9240);
    expect((await app.inject({ method: 'POST', url: '/api/v1/products/OVL-001/listing', headers: headers(alice), payload: { price: 850 } })).statusCode).toBe(201);
    const resale = await app.inject({ method: 'POST', url: '/api/v1/products/OVL-001/purchase', headers: headers(bob), payload: {} });
    expect(resale.statusCode).toBe(201);
    expect((await db.product.findUniqueOrThrow({ where: { id: 'OVL-001' } })).ownerId).toBe(bob.id);
    const beforeTotal = (await db.wallet.findMany()).reduce((sum, wallet) => sum + wallet.balance, 0);
    const race = await Promise.all([alice, bob].map((client) => app.inject({ method: 'POST', url: '/api/v1/products/OVL-003/purchase', headers: headers(client), payload: {} })));
    expect(race.filter((result) => result.statusCode === 201)).toHaveLength(1);
    expect(await db.purchase.count({ where: { productId: 'OVL-003' } })).toBe(1);
    expect((await db.wallet.findMany()).reduce((sum, wallet) => sum + wallet.balance, 0)).toBe(beforeTotal);
    await db.$executeRawUnsafe('CREATE TRIGGER fail_auth_ledger BEFORE INSERT ON WalletTransaction WHEN NEW.kind = \'PURCHASE_DEBIT\' BEGIN SELECT RAISE(ABORT, \'injected failure\'); END');
    const balanceBefore = (await db.wallet.findUniqueOrThrow({ where: { userId: alice.id } })).balance;
    const failed = await app.inject({ method: 'POST', url: '/api/v1/products/OVL-002/purchase', headers: headers(alice), payload: {} });
    expect(failed.statusCode).toBeGreaterThanOrEqual(400);
    expect((await db.wallet.findUniqueOrThrow({ where: { userId: alice.id } })).balance).toBe(balanceBefore);
    expect((await db.product.findUniqueOrThrow({ where: { id: 'OVL-002' } })).ownerId).toBe('lumi');
    await db.$executeRawUnsafe('DROP TRIGGER fail_auth_ledger');
  });

  it('revokes changed, expired and logged-out sessions and resets password via terminal adapter', async () => {
    const second = await login('alice_new');
    const oldSession = await db.session.findUniqueOrThrow({ where: { tokenHash: (await import('./services/auth.js')).digest(second.cookie.split('=')[1]!) } });
    await db.session.update({ where: { id: oldSession.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { cookie: second.cookie } })).statusCode).toBe(401);
    const changed = await app.inject({ method: 'POST', url: '/api/v1/auth/change-password', headers: headers(alice), payload: { currentPassword: initialPassword, newPassword: 'NewStrongPass456!' } });
    expect(changed.statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { cookie: alice.cookie } })).statusCode).toBe(401);
    expect((await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { identifier: 'alice_new', password: initialPassword } })).statusCode).toBe(401);
    alice = await login('alice_new', 'NewStrongPass456!');
    const forgotKnown = await app.inject({ method: 'POST', url: '/api/v1/auth/forgot-password', payload: { email: 'alice@example.test' } });
    const forgotUnknown = await app.inject({ method: 'POST', url: '/api/v1/auth/forgot-password', payload: { email: 'unknown@example.test' } });
    expect(forgotKnown.json()).toEqual(forgotUnknown.json());
    expect(JSON.stringify(forgotKnown.json())).not.toContain('token');
    const resetLink = messages.findLast((item) => item.kind === 'reset' && item.email === 'alice@example.test')?.link;
    const resetToken = tokenFrom(resetLink!);
    await db.passwordResetToken.update({ where: { tokenHash: (await import('./services/auth.js')).digest(resetToken) }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await app.inject({ method: 'POST', url: '/api/v1/auth/reset-password', payload: { token: resetToken, newPassword: 'ExpiredPass456!' } })).statusCode).toBe(400);
    await app.inject({ method: 'POST', url: '/api/v1/auth/forgot-password', payload: { email: 'alice@example.test' } });
    const freshResetLink = messages.findLast((item) => item.kind === 'reset' && item.email === 'alice@example.test')?.link;
    const freshResetToken = tokenFrom(freshResetLink!);
    const reset = await app.inject({ method: 'POST', url: '/api/v1/auth/reset-password', payload: { token: freshResetToken, newPassword: 'FinalStrongPass789!' } });
    expect(reset.statusCode).toBe(200);
    expect((await app.inject({ method: 'POST', url: '/api/v1/auth/reset-password', payload: { token: freshResetToken, newPassword: 'AnotherPass123!' } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { cookie: alice.cookie } })).statusCode).toBe(401);
    alice = await login('alice_new', 'FinalStrongPass789!');
    const another = await login('alice_new', 'FinalStrongPass789!');
    expect((await app.inject({ method: 'GET', url: '/api/v1/auth/sessions', headers: { cookie: alice.cookie } })).json().data.length).toBeGreaterThanOrEqual(2);
    expect((await app.inject({ method: 'POST', url: '/api/v1/auth/logout', headers: headers(another) })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { cookie: another.cookie } })).statusCode).toBe(401);
    expect((await app.inject({ method: 'POST', url: '/api/v1/auth/logout-all', headers: headers(alice) })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { cookie: alice.cookie } })).statusCode).toBe(401);
  });

  it('checks roles from the database and blocks suspended or banned accounts', async () => {
    curator = await register('curator');
    await db.user.update({ where: { id: curator.id }, data: { role: 'ADMIN' } }); // Isolated test setup, equivalent to local bootstrap.
    expect((await app.inject({ method: 'DELETE', url: '/admin/products/OVL-001/listing', headers: headers(curator) })).json().error.code).toBe('EMAIL_VERIFICATION_REQUIRED');
    expect((await app.inject({ method: 'GET', url: '/api/v1/admin/users', headers: { cookie: bob.cookie } })).statusCode).toBe(403);
    expect((await app.inject({ method: 'GET', url: '/api/v1/admin/users', headers: { cookie: curator.cookie } })).statusCode).toBe(200);
    const mod = await register('moderator');
    const promoted = await app.inject({ method: 'PATCH', url: `/api/v1/admin/users/${mod.id}/role`, headers: headers(curator), payload: { role: 'MODERATOR' } });
    expect(promoted.statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { cookie: mod.cookie } })).statusCode).toBe(401);
    const activeMod = await login('moderator');
    const report = await app.inject({ method: 'POST', url: '/products/OVL-001/reports', headers: headers(activeMod), payload: { reason: 'Review this listing for misleading claims' } });
    expect(report.statusCode).toBe(201);
    expect((await app.inject({ method: 'GET', url: '/api/v1/admin/reports', headers: { cookie: activeMod.cookie } })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/api/v1/admin/users', headers: { cookie: activeMod.cookie } })).statusCode).toBe(403);
    expect((await app.inject({ method: 'POST', url: `/api/v1/admin/reports/${report.json().data.id}/resolve`, headers: headers(activeMod), payload: {} })).statusCode).toBe(200);
    const suspended = await app.inject({ method: 'PATCH', url: `/api/v1/admin/users/${bob.id}/status`, headers: headers(curator), payload: { status: 'SUSPENDED' } });
    expect(suspended.statusCode).toBe(200);
    expect((await app.inject({ method: 'POST', url: '/api/v1/products/OVL-005/purchase', headers: headers(bob), payload: {} })).statusCode).toBeGreaterThanOrEqual(400);
    expect((await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { identifier: 'bobuser', password: initialPassword } })).statusCode).toBe(401);
    await app.inject({ method: 'PATCH', url: `/api/v1/admin/users/${bob.id}/status`, headers: headers(curator), payload: { status: 'ACTIVE' } });
    bob = await login('bobuser');
    await app.inject({ method: 'PATCH', url: `/api/v1/admin/users/${bob.id}/status`, headers: headers(curator), payload: { status: 'BANNED' } });
    expect((await app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { cookie: bob.cookie } })).statusCode).toBe(401);
    expect((await app.inject({ method: 'GET', url: '/api/v1/admin/audit-logs', headers: { cookie: curator.cookie } })).json().data.length).toBeGreaterThanOrEqual(2);
  });

  it('deactivates and deletes accounts without deleting purchase or ownership history', async () => {
    const retiring = await register('retiring');
    const retiringToken = tokenFrom(messages.find(item => item.email === 'retiring@example.test' && item.kind === 'verify')!.link);
    expect((await app.inject({ method: 'POST', url: '/api/v1/auth/verify-email', payload: { token: retiringToken } })).statusCode).toBe(200);
    const proposed = await app.inject({ method: 'POST', url: '/submissions', headers: headers(retiring), payload: { name: 'Retired Star', marketId: 'space', description: 'A tiny star kept in a glass room.', abilities: 'Quiet light' } });
    expect(proposed.statusCode).toBe(201);
    const purchase = await app.inject({ method: 'POST', url: '/api/v1/products/OVL-005/purchase', headers: headers(retiring), payload: {} });
    expect(purchase.statusCode).toBe(201);
    const deactivated = await app.inject({ method: 'POST', url: '/api/v1/users/me/deactivate', headers: headers(retiring), payload: {} });
    expect(deactivated.statusCode).toBe(200);
    expect((await db.user.findUniqueOrThrow({ where: { id: retiring.id } })).status).toBe('SUSPENDED');
    const deniedApproval = await app.inject({ method: 'POST', url: `/admin/submissions/${proposed.json().data.id}/approve`, headers: headers(curator), payload: {} });
    expect(deniedApproval.statusCode).toBe(409);
    expect((await db.submission.findUniqueOrThrow({ where: { id: proposed.json().data.id } })).status).toBe('PENDING');
    await app.inject({ method: 'PATCH', url: `/api/v1/admin/users/${retiring.id}/status`, headers: headers(curator), payload: { status: 'ACTIVE' } });
    const restored = await login('retiring');
    expect((await app.inject({ method: 'DELETE', url: '/api/v1/users/me', headers: headers(restored), payload: { password: initialPassword } })).statusCode).toBe(200);
    expect((await db.user.findUniqueOrThrow({ where: { id: retiring.id } })).status).toBe('DELETED');
    expect(await db.purchase.count({ where: { buyerId: retiring.id } })).toBe(1);
    expect(await db.ownershipEvent.count({ where: { toUserId: retiring.id, purchaseId: { not: null } } })).toBe(1);
    expect(await db.userCredential.findUnique({ where: { userId: retiring.id } })).toBeNull();
  });
});
