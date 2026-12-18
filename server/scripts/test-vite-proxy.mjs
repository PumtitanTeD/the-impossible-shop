// Real HTTP test through Vite's same-origin proxy. Leaves one suspended QA account for audit.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createDatabase } from '../dist/src/db.js';
import { assertDatabaseWriteAuthorized } from './database-write-guard.mjs';

if (!process.argv.includes('--write-qa-data')) throw new Error('Pass --write-qa-data; a QA account and submission remain in Supabase');
assertDatabaseWriteAuthorized('proxy-write-test', 'runtime');
const base = 'http://localhost:5173/backend';
const runId = randomBytes(5).toString('hex');
const username = `qafront${runId}`;
const password = `Qa${randomBytes(20).toString('hex')}9!`;
const db = createDatabase();
let userId; let cookie = ''; let csrf = ''; let checks = 0;
const check = (condition, label) => { assert.ok(condition, label); checks++; };
async function request(path, method = 'GET', body, secured = true) {
  const headers = { Origin: 'http://localhost:5173', Accept: 'application/json' };
  if (cookie) headers.Cookie = cookie;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (secured && method !== 'GET') headers['x-csrf-token'] = csrf;
  const response = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: response.status, data: await response.json(), setCookie: response.headers.get('set-cookie') };
}
const expect = (response, status, label) => { check(response.status === status, `${label}: HTTP ${response.status} instead of ${status} (${response.data.error?.message ?? ''})`); return response.data.data; };

try {
  await db.$connect();
  check((await request('/health')).data.data.database === 'ok', 'proxy reaches PostgreSQL');
  check((await request('/markets')).data.data.length === 4, 'four markets through proxy');
  const registered = await request('/api/v1/auth/register', 'POST', { username, email: `${username}@example.test`, password, displayName: 'Frontend QA' }, false);
  userId = expect(registered, 201, 'register').id;
  cookie = registered.setCookie?.split(';')[0] ?? '';
  check(cookie.length > 20, 'HttpOnly session cookie issued');
  check((await request('/api/v1/auth/me')).data.data.id === userId, 'session survives next request');
  csrf = expect(await request('/api/v1/auth/csrf'), 200, 'CSRF').csrfToken;
  check((await request('/api/v1/users/me/wallet')).data.data.balance === 10000, 'wallet starts at 10000 DC');
  expect(await request('/api/v1/users/me', 'PATCH', { bio: 'Proxy integration QA' }), 200, 'profile update');
  check((await request('/api/v1/users/me')).data.data.profile.bio === 'Proxy integration QA', 'profile persisted');
  expect(await request('/me/wishlist/OVL-001', 'PUT'), 200, 'wishlist');
  expect(await request('/products/OVL-001/like', 'PUT'), 200, 'like');
  check((await request('/me/wishlist')).data.data.some(row => row.productId === 'OVL-001'), 'wishlist persisted');
  check((await request('/me/likes')).data.data.some(row => row.productId === 'OVL-001'), 'like persisted');
  expect(await request('/products/OVL-001/review', 'PUT', { rating: 5, text: 'QA review' }), 200, 'review');
  check((await request('/products/OVL-001/reviews')).data.data.some(row => row.userId === userId), 'review persisted');
  const submission = expect(await request('/submissions', 'POST', { name: `Proxy Artifact ${runId}`, marketId: 'space', description: 'A virtual artifact for integration testing.', abilities: 'Reflects signals', notes: '' }), 201, 'submission');
  check((await request('/me/submissions')).data.data.some(row => row.id === submission.id && row.status === 'PENDING'), 'submission pending');
  check((await request('/admin/overview')).status === 403, 'USER cannot read Admin API');
  check((await request('/me/wishlist/OVL-002', 'PUT', undefined, false)).status === 403, 'CSRF required');
  expect(await request('/api/v1/auth/logout', 'POST', {}), 200, 'logout');
  check((await request('/api/v1/auth/me')).status === 401, 'session revoked');
  const loggedIn = await request('/api/v1/auth/login', 'POST', { identifier: username, password }, false);
  expect(loggedIn, 200, 'login after logout');
  cookie = loggedIn.setCookie?.split(';')[0] ?? '';
  check((await request('/api/v1/auth/me')).data.data.id === userId, 'new session valid');
  console.log(JSON.stringify({ status: 'PASS', runId, checks, transport: 'Vite proxy -> Fastify -> Supabase', qaUserId: userId }));
} catch (error) {
  console.error(JSON.stringify({ status: 'FAIL', checks, reason: error instanceof Error ? error.message : 'unknown' }));
  process.exitCode = 1;
} finally {
  if (userId) {
    await db.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
    await db.user.update({ where: { id: userId }, data: { status: 'SUSPENDED' } });
    console.log(JSON.stringify({ qaAccountSuspended: true, qaRecordsRetainedForAudit: true }));
  }
  await db.$disconnect();
}
