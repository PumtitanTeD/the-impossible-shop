// Only for a NEW, EMPTY localhost PostgreSQL test database; never run in this preparation phase without PostgreSQL.
// Usage: PG_TEST_URL=postgresql://.../ovl111_test node postgresql/scripts/import-local.mjs <ignored export directory>
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { localPgEnvironment, runLocal } from './local-target.mjs';
import { assertDatabaseWriteAuthorized } from '../../scripts/database-write-guard.mjs';

assertDatabaseWriteAuthorized('import-local', 'local-postgres-test');
const directory = resolve(process.argv[2] ?? 'backups/postgresql-transfer');
const backupRoot = resolve('backups');
if (directory !== backupRoot && !directory.startsWith(`${backupRoot}${sep}`)) throw new Error('Transfer directory must be under ignored backups');
const sqlPath = resolve(directory, 'postgres-import.sql');
const manifest = JSON.parse(readFileSync(resolve(directory, 'transfer-manifest.json'), 'utf8'));
const sqlHash = createHash('sha256').update(readFileSync(sqlPath)).digest('hex');
if (manifest.format !== 'OVL111-postgres-transfer-v1' || sqlHash !== manifest.sqlSha256) throw new Error('Transfer checksum mismatch');
const env = localPgEnvironment();
const existing = Number(runLocal('psql', ['-X', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-c', "SELECT count(*) FROM pg_catalog.pg_tables WHERE schemaname='public'"], env));
if (!Number.isInteger(existing) || existing !== 0) throw new Error('PostgreSQL test database must be empty; refusing to overwrite existing tables');
runLocal(process.execPath, [resolve('node_modules/prisma/build/index.js'), 'migrate', 'deploy', '--config', 'postgresql/prisma.config.ts'], env);
runLocal('psql', ['-q', '-X', '-v', 'ON_ERROR_STOP=1', '-f', sqlPath], env);
runLocal(process.execPath, [resolve('postgresql/scripts/verify-postgres.mjs'), directory], env);
console.log(JSON.stringify({ status: 'PASS', destination: 'localhost test PostgreSQL', tables: Object.keys(manifest.counts).length, totalRows: manifest.totalRows }));
