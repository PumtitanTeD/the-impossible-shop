// Restore a validated snapshot to a NEW path under ignored backups. Never replaces dev.db.
// Usage: node scripts/restore-sqlite-copy.mjs <backup.db> <new-restored.db>
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, realpathSync } from 'node:fs';
import { resolve, sep } from 'node:path';

const require = createRequire(import.meta.url);
const Sqlite = require('better-sqlite3');
if (!process.argv[2] || !process.argv[3]) throw new Error('Specify source backup and new destination paths');
const backupRoot = realpathSync(resolve('backups'));
const source = realpathSync(resolve(process.argv[2]));
const destination = resolve(process.argv[3]);
if (!source.startsWith(`${backupRoot}${sep}`) || !destination.startsWith(`${backupRoot}${sep}`) || source === destination || existsSync(destination)) {
  throw new Error('Source and unused destination must be distinct paths inside ignored backups');
}
const db = new Sqlite(source, { readonly: true, fileMustExist: true });
if (db.pragma('integrity_check', { simple: true }) !== 'ok' || db.pragma('foreign_key_check').length) throw new Error('Backup did not pass integrity checks');
await db.backup(destination);
db.close();
const audit = JSON.parse(execFileSync(process.execPath, [resolve('scripts/audit-database.mjs'), destination], { encoding: 'utf8' }));
console.log(JSON.stringify({ status: 'PASS', destination, integrity: audit.integrity, foreignKeyViolations: audit.foreignKeyViolations, counts: audit.counts }));
