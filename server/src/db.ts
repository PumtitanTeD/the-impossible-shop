import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/postgresql/client.js';
import { configuredPostgresUrl } from './database-url.js';

const envPath = resolve('server/.env');
const localEnvPath = resolve('.env');
if (process.env.NODE_ENV !== 'production') {
  if (existsSync(localEnvPath)) process.loadEnvFile(localEnvPath);
  else if (existsSync(envPath)) process.loadEnvFile(envPath);
}

export function createDatabase(url = process.env.NODE_ENV === 'production' ? process.env.PRODUCTION_DATABASE_URL : process.env.DATABASE_URL): PrismaClient {
  if (process.env.NODE_ENV === 'production') {
    if (process.env.OVL_DB_ENVIRONMENT !== 'production') throw new Error('Production database environment is not identified');
    if (!process.env.PRODUCTION_DATABASE_URL || url !== process.env.PRODUCTION_DATABASE_URL) throw new Error('Production requires PRODUCTION_DATABASE_URL');
    const parsed = new URL(url);
    if (!/\.supabase\.(com|co)$/i.test(parsed.hostname) || !parsed.password || /YOUR-|PROJECT-|POOLER-HOST|invalid/i.test(url)) throw new Error('Production requires a dedicated Supabase PostgreSQL target');
    const target = databaseFingerprint(url);
    const approved = process.env.OVL_PRODUCTION_DB_FINGERPRINT?.toLowerCase();
    const development = process.env.OVL_DEVELOPMENT_DB_FINGERPRINT?.toLowerCase();
    if (!approved || !development || target !== approved || approved === development || (process.env.DATABASE_URL && databaseFingerprint(process.env.DATABASE_URL) === target)) throw new Error('Production database identity is missing, mismatched or shared with Development');
  }
  if (!url || !/^postgres(?:ql)?:\/\//i.test(url) || /\[YOUR-|\[PROJECT-|invalid/i.test(url)) {
    throw new Error('A valid PostgreSQL database target is required');
  }
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: configuredPostgresUrl(url), max: 5, connectionTimeoutMillis: 10_000 }) });
}

export function databaseFingerprint(raw: string): string {
  let url: URL;
  try { url = new URL(raw); } catch { throw new Error('Invalid PostgreSQL target'); }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || !url.username || !url.pathname.slice(1)) throw new Error('Invalid PostgreSQL target');
  const host = url.hostname.toLowerCase();
  const username = decodeURIComponent(url.username).toLowerCase();
  const database = decodeURIComponent(url.pathname.slice(1)).toLowerCase();
  const isSupabase = host.endsWith('.supabase.com') || host.endsWith('.supabase.co');
  const projectRef = host.startsWith('db.') ? host.split('.')[1] : username.includes('.') ? username.split('.')[1] : '';
  if (isSupabase && !projectRef) throw new Error('Supabase project cannot be identified');
  const identity = isSupabase ? `supabase:${projectRef}:${database}` : `postgres:${host}:${url.port || '5432'}:${database}:${username}`;
  return `sha256:${createHash('sha256').update(identity).digest('hex').slice(0, 12)}`;
}

export type Database = ReturnType<typeof createDatabase>;
