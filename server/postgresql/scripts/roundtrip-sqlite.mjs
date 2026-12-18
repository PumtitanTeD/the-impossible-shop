// Offline transform test only. SQLite replay is NOT PostgreSQL integration testing.
// Usage: node postgresql/scripts/roundtrip-sqlite.mjs <ignored export directory>
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { TABLES, normalize, postgresColumns } from './transfer-model.mjs';

const require = createRequire(import.meta.url);
const Sqlite = require('better-sqlite3');
const directory = resolve(process.argv[2] ?? 'backups/postgresql-transfer');
const backupRoot = resolve('backups');
if (directory !== backupRoot && !directory.startsWith(`${backupRoot}${sep}`)) throw new Error('Transfer directory must be under ignored backups');
const source = JSON.parse(readFileSync(resolve(directory, 'sqlite-export.json'), 'utf8'));
const manifest = JSON.parse(readFileSync(resolve(directory, 'transfer-manifest.json'), 'utf8'));
const sql = readFileSync(resolve(directory, 'postgres-import.sql'), 'utf8');
const hash = createHash('sha256').update(sql).digest('hex');
if (manifest.format !== 'OVL111-postgres-transfer-v1' || hash !== manifest.sqlSha256) throw new Error('Import SQL checksum mismatch');
const dir = mkdtempSync(join(tmpdir(), 'ovl111-pg-prep-roundtrip-'));
const path = join(dir, 'copy.db');
try {
  writeFileSync(path, '');
  const url = `file:${path.replaceAll('\\', '/')}`;
  execFileSync(process.execPath, [resolve('node_modules/prisma/build/index.js'), 'migrate', 'deploy', '--config', 'prisma/sqlite.config.ts'], { cwd: process.cwd(), env: { ...process.env, DATABASE_URL: url }, stdio: 'pipe' });
  const db = new Sqlite(path);
  db.pragma('foreign_keys = ON');
  db.exec(sql.replace(/^SET standard_conforming_strings = on;\r?\n/m, ''));
  const types = postgresColumns();
  const counts = {};
  for (const table of TABLES) {
    const columns = types.get(table);
    const normalized = (row) => JSON.stringify(columns.map(({ name, type }) => normalize(row[name], type)));
    const expected = source[table].map(normalized).sort();
    const actual = db.prepare(`SELECT * FROM "${table}"`).all().map(normalized).sort();
    if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error(`Round-trip content differs in ${table}`);
    counts[table] = actual.length;
  }
  db.close();
  const audit = JSON.parse(execFileSync(process.execPath, [resolve('scripts/audit-database.mjs'), path], { encoding: 'utf8' }));
  console.log(JSON.stringify({ test: 'SQLite-only offline replay', tables: TABLES.length, totalRows: Object.values(counts).reduce((sum, n) => sum + n, 0), foreignKeyViolations: audit.foreignKeyViolations, walletLedgerMismatch: audit.walletLedgerMismatch, productOwnerHistoryMismatch: audit.productOwnerHistoryMismatch, adminLedgerAuditMismatch: audit.adminLedgerAuditMismatch }));
} finally {
  const target = resolve(dir);
  const base = resolve(tmpdir());
  if (!target.startsWith(`${base}${sep}`) || !target.split(sep).at(-1)?.startsWith('ovl111-pg-prep-roundtrip-')) throw new Error('Unsafe temporary cleanup path');
  rmSync(target, { recursive: true, force: true });
}
