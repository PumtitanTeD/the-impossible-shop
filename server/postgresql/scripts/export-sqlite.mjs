// Usage: node postgresql/scripts/export-sqlite.mjs <SQLite snapshot> <ignored output directory>
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { TABLES } from './transfer-model.mjs';

const require = createRequire(import.meta.url);
const Sqlite = require('better-sqlite3');
const source = realpathSync(resolve(process.argv[2] ?? ''));
const output = resolve(process.argv[3] ?? 'backups/postgresql-transfer');
const backupRoot = resolve('backups');
if (source === realpathSync(resolve('prisma/dev.db'))) throw new Error('Export from a SQLite snapshot, never directly from dev.db');
if (output !== backupRoot && !output.startsWith(`${backupRoot}${sep}`)) throw new Error('Sensitive export must stay under the ignored server/backups directory');
if (existsSync(resolve(output, 'sqlite-export.json')) || existsSync(resolve(output, 'export-manifest.json'))) throw new Error('Refusing to overwrite a previous transfer');

const audit = JSON.parse(execFileSync(process.execPath, [resolve('scripts/audit-database.mjs'), source], { encoding: 'utf8' }));
const db = new Sqlite(source, { readonly: true, fileMustExist: true });
const actualTables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name!='_prisma_migrations'").all().map((row) => row.name);
if (actualTables.length !== TABLES.length || actualTables.some((name) => !TABLES.includes(name))) throw new Error('Snapshot table inventory differs from transfer model');
for (const [table, key] of [['OwnershipEvent', 'productId'], ['WalletTransaction', 'walletUserId']]) {
  const ties = db.prepare(`SELECT count(*) n FROM (SELECT "${key}", "createdAt" FROM "${table}" GROUP BY "${key}", "createdAt" HAVING count(*) > 1)`).get().n;
  if (ties) throw new Error(`${table} has ambiguous same-timestamp order for ${ties} groups; resolve chronology before migration`);
}
const tables = {};
const counts = {};
const expiredAuthTables = new Set(['Session', 'PasswordResetToken', 'EmailVerificationToken']);
for (const table of TABLES) {
  // Session and one-time token hashes stay in SQLite; every user logs in again after cutover.
  tables[table] = expiredAuthTables.has(table) ? [] : db.prepare(`SELECT * FROM "${table}" ORDER BY rowid`).all();
  counts[table] = tables[table].length;
}
db.close();
const rowsJson = JSON.stringify(tables);
const hash = (value) => createHash('sha256').update(value).digest('hex');
const manifest = { format: 'OVL111-sqlite-export-v1', sourceSha256: hash(readFileSync(source)), rowsSha256: hash(rowsJson), counts, excludedEphemeralAuth: [...expiredAuthTables], integrity: { sqlite: audit.integrity, foreignKeyViolations: audit.foreignKeyViolations, walletLedgerMismatch: audit.walletLedgerMismatch, productOwnerHistoryMismatch: audit.productOwnerHistoryMismatch } };
mkdirSync(output, { recursive: true });
writeFileSync(resolve(output, 'sqlite-export.json'), rowsJson, { flag: 'wx', mode: 0o600 });
writeFileSync(resolve(output, 'export-manifest.json'), JSON.stringify(manifest, null, 2), { flag: 'wx', mode: 0o600 });
console.log(JSON.stringify({ output, tables: TABLES.length, totalRows: Object.values(counts).reduce((sum, n) => sum + n, 0), sourceIntegrity: audit.integrity }));
