import { createRequire } from 'node:module';
import { existsSync, mkdirSync, realpathSync } from 'node:fs';
import { resolve, sep } from 'node:path';

const require = createRequire(import.meta.url);
const Database = require('better-sqlite3');
const source = realpathSync(resolve(process.argv[2] ?? 'prisma/dev.db'));
const target = resolve(process.argv[3] ?? '');
const backupRoot = resolve('backups');
if (!process.argv[3] || (target !== backupRoot && !target.startsWith(`${backupRoot}${sep}`))) throw new Error('Backup destination must be under server/backups');
if (existsSync(target)) throw new Error('Refusing to overwrite an existing backup');
mkdirSync(resolve(target, '..'), { recursive: true });
const db = new Database(source, { readonly: true, fileMustExist: true });
try {
  await db.backup(target);
} finally {
  db.close();
}
console.log('SQLite snapshot created under ignored backups directory');
