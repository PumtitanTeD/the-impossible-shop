import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import pg from 'pg';

if (existsSync(resolve('.env'))) process.loadEnvFile(resolve('.env'));

function checkedUrl(raw, name) {
  if (!raw) throw new Error(`${name} is missing; fill server/.env locally`);
  let url;
  try { url = new URL(raw); } catch { throw new Error(`${name} is not a valid URL`); }
  if (!['postgresql:', 'postgres:'].includes(url.protocol)) throw new Error(`${name} must be a PostgreSQL URL`);
  if (!url.hostname.endsWith('.supabase.com') || !url.username || !url.password || /YOUR-|PROJECT-REF|POOLER-HOST|invalid/i.test(raw)) {
    throw new Error(`${name} needs a real Supabase PostgreSQL host, username and password`);
  }
  if (/^\[.*\]$/.test(decodeURIComponent(url.password))) throw new Error(`${name} still has placeholder brackets around the password`);
  if (url.port === '6543') throw new Error(`${name} must use Direct or Session pooler port 5432, not transaction pooler port 6543`);
  const caPath = resolve(process.env.SUPABASE_CA_CERT_PATH || 'private/supabase-ca.crt');
  if (process.env.SUPABASE_CA_CERT_PATH && !existsSync(caPath)) throw new Error('SUPABASE_CA_CERT_PATH does not exist');
  if (existsSync(caPath)) {
    if (!readFileSync(caPath, 'utf8').includes('-----BEGIN CERTIFICATE-----')) throw new Error('Supabase CA certificate is not PEM format');
    url.searchParams.set('sslmode', 'verify-full');
    url.searchParams.set('sslrootcert', caPath);
  } else if (!url.searchParams.has('sslmode')) url.searchParams.set('sslmode', 'require');
  return url;
}

export function connectionUrls() {
  const runtime = checkedUrl(process.env.DATABASE_URL, 'DATABASE_URL');
  const migration = checkedUrl(process.env.DIRECT_URL || process.env.DATABASE_URL, 'DIRECT_URL/DATABASE_URL');
  const projectRef = (value) => value.hostname.startsWith('db.') ? value.hostname.split('.')[1] : value.username.split('.')[1];
  if (projectRef(runtime) !== projectRef(migration)) throw new Error('DATABASE_URL and DIRECT_URL target different Supabase projects');
  return { runtime, migration };
}

export function postgresClient(purpose = 'migration') {
  const urls = connectionUrls();
  return new pg.Client({ connectionString: urls[purpose].toString(), connectionTimeoutMillis: 10_000 });
}

export async function connect(client) {
  try { await client.connect(); }
  catch (error) {
    if (error?.code === 'SELF_SIGNED_CERT_IN_CHAIN' || error?.code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE') {
      throw new Error('Supabase TLS certificate was not trusted; download its CA certificate to server/private/supabase-ca.crt');
    }
    throw new Error(`Supabase connection failed (${error?.code ?? 'UNKNOWN'}); check server/.env and network`);
  }
}
