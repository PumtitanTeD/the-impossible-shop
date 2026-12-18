import { spawnSync } from 'node:child_process';

export function localPgEnvironment() {
  const raw = process.env.PG_TEST_URL;
  if (!raw) throw new Error('PG_TEST_URL is required for a local PostgreSQL test database');
  const url = new URL(raw);
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) throw new Error('Only a localhost PostgreSQL test database is permitted');
  const database = decodeURIComponent(url.pathname.slice(1));
  if (!/test/i.test(database) || !database || url.search) throw new Error('Database name must contain test and URL query parameters are not supported');
  return {
    ...process.env,
    PGHOST: url.hostname === '[::1]' ? '::1' : url.hostname,
    PGPORT: url.port || '5432',
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: database,
    PGSSLMODE: 'disable',
    PG_PREP_DATABASE_URL: raw,
  };
}

export function runLocal(command, args, env) {
  const result = spawnSync(command, args, { cwd: process.cwd(), env, encoding: 'utf8', windowsHide: true, maxBuffer: 8 * 1024 * 1024 });
  if (result.error) throw new Error(`${command} is unavailable or failed to start`);
  if (result.status !== 0) throw new Error(`${command} exited ${result.status}; inspect local DB configuration without logging credentials or export contents`);
  return result.stdout.trim();
}
