import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { TABLES, postgresColumns, normalize } from './transfer-model.mjs';

export function readTransfer(directoryArg) {
  const directory = resolve(directoryArg ?? 'backups/supabase-transfer');
  const backupRoot = resolve('backups');
  if (directory !== backupRoot && !directory.startsWith(`${backupRoot}${sep}`)) throw new Error('Transfer directory must be under ignored server/backups');
  const rowsJson = readFileSync(resolve(directory, 'sqlite-export.json'), 'utf8');
  const manifest = JSON.parse(readFileSync(resolve(directory, 'export-manifest.json'), 'utf8'));
  const hash = createHash('sha256').update(rowsJson).digest('hex');
  if (manifest.format !== 'OVL111-sqlite-export-v1' || hash !== manifest.rowsSha256) throw new Error('SQLite export checksum or format mismatch');
  if (manifest.integrity.sqlite !== 'ok' || Object.entries(manifest.integrity).some(([key, value]) => key !== 'sqlite' && value !== 0)) throw new Error('SQLite source integrity check failed');
  const tables = JSON.parse(rowsJson);
  if (Object.keys(tables).length !== TABLES.length || TABLES.some((table) => !Object.hasOwn(tables, table))) throw new Error('Export table inventory mismatch');
  const columns = postgresColumns();
  for (const table of TABLES) {
    const fields = columns.get(table);
    if (!Array.isArray(tables[table]) || tables[table].length !== manifest.counts[table]) throw new Error(`Row count mismatch: ${table}`);
    for (const row of tables[table]) {
      if (Object.keys(row).length !== fields.length || fields.some(({ name }) => !Object.hasOwn(row, name))) throw new Error(`Column mismatch: ${table}`);
      for (const { name, type } of fields) normalize(row[name], type);
    }
  }
  for (const table of ['Session', 'PasswordResetToken', 'EmailVerificationToken']) {
    if (tables[table].length) throw new Error(`${table} must be empty; auth tokens cannot be carried to Supabase`);
  }
  return { directory, manifest, tables, columns };
}
