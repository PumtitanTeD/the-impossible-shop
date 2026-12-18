// Isolated, reproducible localhost API benchmark. Build the server first.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { createRequire } from 'node:module';
import { createApp } from '../dist/src/app.js';
import { createDatabase } from '../dist/src/sqlite-db.js';
import { COOKIE_NAME, createSession, digest, freshToken } from '../dist/src/services/auth.js';

const require = createRequire(import.meta.url);
const Sqlite = require('better-sqlite3');
const dir = mkdtempSync(join(tmpdir(), 'ovl111-perf-'));
const path = join(dir, 'perf.db');
const url = `file:${path.replaceAll('\\', '/')}`;
let db;
let app;
const percentile = (numbers, pct) => {
  const sorted = [...numbers].sort((a, b) => a - b);
  return Math.round(sorted[Math.ceil(sorted.length * pct) - 1] * 100) / 100;
};

try {
  writeFileSync(path, '');
  execFileSync(process.execPath, [resolve('node_modules/prisma/build/index.js'), 'migrate', 'deploy', '--config', 'prisma/sqlite.config.ts'], {
    cwd: process.cwd(), env: { ...process.env, DATABASE_URL: url }, stdio: 'pipe',
  });
  const sqlite = new Sqlite(path);
  sqlite.pragma('foreign_keys = ON');
  const seedStarted = performance.now();
  sqlite.transaction(() => {
    const market = sqlite.prepare('INSERT INTO Market (id,name,shortName,tagline,description,symbol,tone) VALUES (?,?,?,?,?,?,?)');
    for (const id of ['fantasy', 'historical', 'space', 'future']) market.run(id, `${id} benchmark`, id, 'Synthetic items', 'Synthetic benchmark market', '*', 'blue');
    const user = sqlite.prepare('INSERT INTO User (id,name,role,kind,status) VALUES (?,?,\'USER\',\'REGISTERED\',\'ACTIVE\')');
    const wallet = sqlite.prepare('INSERT INTO Wallet (userId,balance) VALUES (?,10099)');
    const transaction = sqlite.prepare('INSERT INTO WalletTransaction (id,walletUserId,delta,balanceAfter,kind) VALUES (?,?,?,?,?)');
    for (let i = 0; i < 100; i++) {
      const id = `perf-user-${String(i).padStart(3, '0')}`;
      user.run(id, `Synthetic User ${i}`);
      wallet.run(id);
      for (let j = 0; j < 100; j++) transaction.run(`perf-ledger-${i}-${j}`, id, j === 0 ? 10000 : 1, 10000 + j, j === 0 ? 'INITIAL_GRANT' : 'PERF_CREDIT');
    }
    const product = sqlite.prepare("INSERT INTO Product (id,name,description,marketId,creatorId,ownerId,rarity,image,status,abilities,notes,updatedAt) VALUES (?,?,?,?,?,?,?,'/assets/placeholders/fantasy.svg','ACTIVE','','',CURRENT_TIMESTAMP)");
    const ownership = sqlite.prepare('INSERT INTO OwnershipEvent (id,productId,toUserId) VALUES (?,?,?)');
    const listing = sqlite.prepare("INSERT INTO Listing (id,productId,sellerId,price,status,updatedAt) VALUES (?,?,?,?, 'ACTIVE',CURRENT_TIMESTAMP)");
    const markets = ['fantasy', 'historical', 'space', 'future'];
    for (let i = 0; i < 1000; i++) {
      const id = `PERF-${String(i).padStart(4, '0')}`;
      const owner = `perf-user-${String(i % 100).padStart(3, '0')}`;
      product.run(id, `Synthetic Artifact ${i}`, `A synthetic artifact for search and pagination ${i}.`, markets[i % 4], owner, owner, 'Rare');
      ownership.run(`perf-owner-${i}`, id, owner);
      if (i === 0) listing.run('perf-listing-0', id, owner, 50);
    }
  })();
  sqlite.close();
  const seedMs = Math.round(performance.now() - seedStarted);
  db = createDatabase(url);
  app = await createApp(db, { mail: { async send() {} } });
  await app.ready();
  const rssBefore = process.memoryUsage().rss;
  const sample = async (name, request, times = 25) => {
    const durations = [];
    for (let i = 0; i < times; i++) {
      const start = performance.now();
      const response = await app.inject(request);
      if (response.statusCode !== 200) throw new Error(`${name} returned ${response.statusCode}: ${response.body}`);
      durations.push(performance.now() - start);
    }
    return { count: times, medianMs: percentile(durations, 0.5), p95Ms: percentile(durations, 0.95), maxMs: percentile(durations, 1) };
  };
  const products = await sample('products page', { method: 'GET', url: '/products?page=10&limit=20' });
  const search = await sample('product search', { method: 'GET', url: '/products?q=Artifact%209&limit=20' });
  const sessions = [];
  for (const id of ['perf-user-001', 'perf-user-002']) {
    const issued = await createSession(db, id, { initialWalletDc: 10000, sessionHours: 1, origin: 'http://127.0.0.1:4311', devMailEnabled: false });
    const csrf = freshToken();
    await db.session.update({ where: { id: issued.session.id }, data: { csrfHash: digest(csrf) } });
    sessions.push({ cookie: `${COOKIE_NAME}=${issued.rawToken}`, 'x-csrf-token': csrf });
  }
  const walletHistory = await sample('wallet history', { method: 'GET', url: '/api/v1/users/me/transactions?page=3&limit=20', headers: { cookie: sessions[0].cookie } });
  const concurrentStart = performance.now();
  const concurrent = await Promise.all(Array.from({ length: 16 }, (_, i) => app.inject({ method: 'GET', url: `/products?page=${i + 1}&limit=20` })));
  const concurrentReadMs = Math.round((performance.now() - concurrentStart) * 100) / 100;
  if (concurrent.some((response) => response.statusCode !== 200)) throw new Error('Concurrent read returned an error');
  const purchases = await Promise.all(sessions.map((headers) => app.inject({ method: 'POST', url: '/api/v1/products/PERF-0000/purchase', headers, payload: {} })));
  if (purchases.filter((response) => response.statusCode === 201).length !== 1) throw new Error('Concurrent purchase did not produce exactly one winner');
  const audit = JSON.parse(execFileSync(process.execPath, [resolve('scripts/audit-database.mjs'), path], { encoding: 'utf8' }));
  const rssAfter = process.memoryUsage().rss;
  console.log(JSON.stringify({ dataset: { users: 100, products: 1000, transactionsBeforePurchase: 10000 }, seedMs, api: { products, search, walletHistory, concurrentReads: { count: 16, wallMs: concurrentReadMs }, concurrentPurchase: { statuses: purchases.map((r) => r.statusCode) } }, memory: { rssBeforeBytes: rssBefore, rssAfterBytes: rssAfter, deltaBytes: rssAfter - rssBefore }, integrity: { foreignKeyViolations: audit.foreignKeyViolations, walletLedgerMismatch: audit.walletLedgerMismatch, productOwnerHistoryMismatch: audit.productOwnerHistoryMismatch, purchaseLedgerMismatch: audit.purchaseLedgerMismatch } }, null, 2));
} finally {
  await app?.close();
  await db?.$disconnect();
  if (!dir.startsWith(join(tmpdir(), 'ovl111-perf-'))) throw new Error('Unsafe temporary directory');
  rmSync(dir, { recursive: true, force: true });
}
