import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export function configuredPostgresUrl(raw: string): string {
  const url = new URL(raw);
  const caPath = resolve(process.env.SUPABASE_CA_CERT_PATH || 'private/supabase-ca.crt');
  if (process.env.SUPABASE_CA_CERT_PATH && !existsSync(caPath)) throw new Error('SUPABASE_CA_CERT_PATH does not exist');
  if (existsSync(caPath)) {
    if (!readFileSync(caPath, 'utf8').includes('-----BEGIN CERTIFICATE-----')) throw new Error('Supabase CA certificate is not PEM format');
    url.searchParams.set('sslmode', 'verify-full');
    url.searchParams.set('sslrootcert', caPath);
  } else if (!url.searchParams.has('sslmode')) {
    url.searchParams.set('sslmode', 'require');
  }
  return url.toString();
}
