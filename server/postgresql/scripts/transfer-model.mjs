import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Parent tables precede dependents. Never include Prisma's SQLite migration table.
export const TABLES = [
  'User', 'UserCredential', 'UserProfile', 'UserPreference', 'Session',
  'PasswordResetToken', 'EmailVerificationToken', 'SecurityAuditLog', 'Market',
  'Product', 'Wallet', 'Listing', 'Purchase', 'OwnershipEvent',
  'WalletTransaction', 'Submission', 'Wishlist', 'Like', 'Review', 'Follow',
  'Report', 'AdminAuditLog',
];

export function postgresColumns() {
  const sql = readFileSync(resolve('postgresql/migrations/20261018000100_initial/migration.sql'), 'utf8');
  const result = new Map();
  for (const [, table, body] of sql.matchAll(/CREATE TABLE "([A-Za-z]+)" \(([\s\S]*?)\n\);/g)) {
    const columns = [];
    for (const line of body.split(/\r?\n/)) {
      const match = /^\s+"([A-Za-z][A-Za-z0-9]*)"\s+(TEXT|INTEGER|BOOLEAN|TIMESTAMPTZ\(3\))(?=\s|,|$)/.exec(line);
      if (match) columns.push({ name: match[1], type: match[2] });
    }
    result.set(table, columns);
  }
  if (result.size !== TABLES.length || TABLES.some((table) => !result.has(table))) throw new Error('PostgreSQL baseline table inventory differs from transfer model');
  return result;
}

export function normalize(value, type) {
  if (value === null) return null;
  if (type === 'TIMESTAMPTZ(3)') {
    if (!(value instanceof Date) && (typeof value !== 'string' || !/(Z|[+-]\d{2}:\d{2})$/.test(value))) throw new Error('DateTime lacks an explicit timezone');
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) throw new Error('Invalid DateTime');
    return date.toISOString();
  }
  if (type === 'BOOLEAN') {
    if (![0, 1, false, true].includes(value)) throw new Error('Invalid Boolean');
    return value === 1 || value === true;
  }
  if (type === 'INTEGER') {
    if (!Number.isInteger(value) || value < -2_147_483_648 || value > 2_147_483_647) throw new Error('Integer outside PostgreSQL Int range');
    return value;
  }
  if (type === 'TEXT') {
    if (typeof value !== 'string' || value.includes('\0')) throw new Error('Invalid PostgreSQL text');
    return value;
  }
  throw new Error(`Unsupported PostgreSQL column type ${type}`);
}

export function sqlValue(value, type) {
  const clean = normalize(value, type);
  if (clean === null) return 'NULL';
  if (typeof clean === 'boolean') return clean ? 'TRUE' : 'FALSE';
  if (typeof clean === 'number') return String(clean);
  return `'${clean.replaceAll("'", "''")}'`;
}
