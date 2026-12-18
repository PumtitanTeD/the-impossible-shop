// End-to-end OFFLINE transfer rehearsal on a synthetic SQLite copy, including sale and Admin DC adjustment.
// Build Backend first. This does not contact PostgreSQL or modify prisma/dev.db.
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { createDatabase } from '../../dist/src/sqlite-db.js';
import { seedDatabase } from '../../dist/prisma/seed.js';
import { purchaseProduct } from '../../dist/src/services/economy.js';
import { adjustAdminWallet } from '../../dist/src/services/admin-wallet.js';

const backupRoot = resolve('backups');
const directory = resolve(backupRoot, `postgresql-transfer-rehearsal-${randomUUID()}`);
if (!directory.startsWith(`${backupRoot}${sep}`)) throw new Error('Unsafe rehearsal directory');
const databasePath = resolve(directory, 'source.db');
let db;
try {
  mkdirSync(directory, { recursive: false });
  writeFileSync(databasePath, '', { flag: 'wx' });
  execFileSync(process.execPath, [resolve('node_modules/prisma/build/index.js'), 'migrate', 'deploy', '--config', 'prisma/sqlite.config.ts'], {
    cwd: process.cwd(), env: { ...process.env, DATABASE_URL: `file:${databasePath.replaceAll('\\', '/')}` }, stdio: 'pipe',
  });
  db = createDatabase(`file:${databasePath.replaceAll('\\', '/')}`);
  await seedDatabase(db);
  for (const id of ['nova', 'lumi', 'admin']) await db.user.update({ where: { id }, data: { kind: 'REGISTERED' } });
  await purchaseProduct(db, 'OVL-001', 'lumi');
  await adjustAdminWallet(db, 'admin', 'lumi', { type: 'ADMIN_REWARD', amount: 50, reason: 'Synthetic transfer rehearsal' }, 'synthetic-transfer-rehearsal');
  await db.$disconnect();
  db = undefined;
  const output = resolve(directory, 'transfer');
  const run = (script, args) => execFileSync(process.execPath, [resolve(script), ...args], { cwd: process.cwd(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  run('postgresql/scripts/export-sqlite.mjs', [databasePath, output]);
  run('postgresql/scripts/transform-export.mjs', [output]);
  const replay = JSON.parse(run('postgresql/scripts/roundtrip-sqlite.mjs', [output]));
  if (replay.foreignKeyViolations || replay.walletLedgerMismatch || replay.productOwnerHistoryMismatch || replay.adminLedgerAuditMismatch) throw new Error('Synthetic transfer consistency failed');
  console.log(JSON.stringify({ status: 'PASS', test: 'offline SQLite export-transform-replay', fixture: 'seed + purchase + Admin DC adjustment', tables: replay.tables, totalRows: replay.totalRows }));
} finally {
  await db?.$disconnect();
  if (!directory.startsWith(`${backupRoot}${sep}`) || !directory.split(sep).at(-1)?.startsWith('postgresql-transfer-rehearsal-')) throw new Error('Unsafe rehearsal cleanup path');
  rmSync(directory, { recursive: true, force: true });
}
