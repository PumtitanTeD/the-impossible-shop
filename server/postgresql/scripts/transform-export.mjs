// Usage: node postgresql/scripts/transform-export.mjs <ignored export directory>
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { TABLES, postgresColumns, sqlValue } from './transfer-model.mjs';

const directory = resolve(process.argv[2] ?? 'backups/postgresql-transfer');
const backupRoot = resolve('backups');
if (directory !== backupRoot && !directory.startsWith(`${backupRoot}${sep}`)) throw new Error('Sensitive transfer must stay under server/backups');
const sqlPath = resolve(directory, 'postgres-import.sql');
const manifestPath = resolve(directory, 'transfer-manifest.json');
if (existsSync(sqlPath) || existsSync(manifestPath)) throw new Error('Refusing to overwrite a previous transformation');
const rowsJson = readFileSync(resolve(directory, 'sqlite-export.json'), 'utf8');
const exportManifest = JSON.parse(readFileSync(resolve(directory, 'export-manifest.json'), 'utf8'));
const hash = (value) => createHash('sha256').update(value).digest('hex');
if (exportManifest.format !== 'OVL111-sqlite-export-v1' || hash(rowsJson) !== exportManifest.rowsSha256) throw new Error('Export checksum or format mismatch');
const tables = JSON.parse(rowsJson);
if (Object.keys(tables).length !== TABLES.length || Object.keys(tables).some((name) => !TABLES.includes(name))) throw new Error('Export table inventory mismatch');
const target = postgresColumns();
const lines = ['-- Contains personal data and authentication hashes. Keep in ignored backups only.', 'SET standard_conforming_strings = on;', 'BEGIN;'];
const counts = {};
for (const table of TABLES) {
  const columns = target.get(table);
  const names = columns.map((column) => column.name);
  const rows = tables[table];
  if (!Array.isArray(rows) || rows.length !== exportManifest.counts[table]) throw new Error(`Row count mismatch for ${table}`);
  counts[table] = rows.length;
  for (const row of rows) {
    if (Object.keys(row).length !== names.length || names.some((name) => !(name in row))) throw new Error(`Column mismatch for ${table}`);
    lines.push(`INSERT INTO "${table}" (${names.map((name) => `"${name}"`).join(', ')}) VALUES (${columns.map(({ name, type }) => sqlValue(row[name], type)).join(', ')});`);
  }
}
lines.push('COMMIT;', '');
const sql = lines.join('\n');
const manifest = { format: 'OVL111-postgres-transfer-v1', sourceRowsSha256: exportManifest.rowsSha256, sqlSha256: hash(sql), counts, totalRows: Object.values(counts).reduce((sum, value) => sum + value, 0) };
writeFileSync(sqlPath, sql, { flag: 'wx', mode: 0o600 });
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), { flag: 'wx', mode: 0o600 });
console.log(JSON.stringify({ tables: TABLES.length, totalRows: manifest.totalRows, sqlBytes: Buffer.byteLength(sql), output: sqlPath }));
