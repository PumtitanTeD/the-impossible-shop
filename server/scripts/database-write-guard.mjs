import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ALLOWED_ENVIRONMENTS = new Set(['development', 'test', 'staging']);
const TARGET_KINDS = new Set(['runtime', 'migration', 'sqlite', 'local-postgres-test']);

const fingerprint = (identity) => `sha256:${createHash('sha256').update(identity).digest('hex').slice(0, 12)}`;

function serverRoot(cwd) {
  return basename(cwd).toLowerCase() === 'server' ? cwd : resolve(cwd, 'server');
}

export function loadProjectEnvironment(cwd = process.cwd()) {
  const localEnv = resolve(cwd, '.env');
  const nestedServerEnv = resolve(cwd, 'server/.env');
  if (existsSync(localEnv)) process.loadEnvFile(localEnv);
  else if (existsSync(nestedServerEnv)) process.loadEnvFile(nestedServerEnv);
}

function postgresTarget(raw, source) {
  if (!raw) throw new Error(`Database write blocked: ${source} is missing`);
  let url;
  try { url = new URL(raw); }
  catch { throw new Error(`Database write blocked: ${source} is not a valid URL`); }
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw new Error(`Database write blocked: ${source} is not PostgreSQL`);
  if (/YOUR-|PROJECT-REF|POOLER-HOST|invalid/i.test(raw)) throw new Error(`Database write blocked: ${source} is a placeholder`);

  const host = url.hostname.toLowerCase();
  const username = decodeURIComponent(url.username).toLowerCase();
  const database = decodeURIComponent(url.pathname.slice(1)).toLowerCase();
  const isSupabase = host.endsWith('.supabase.com') || host.endsWith('.supabase.co');
  const projectRef = host.startsWith('db.') ? host.split('.')[1] : username.includes('.') ? username.split('.')[1] : '';
  if (isSupabase && !projectRef) throw new Error(`Database write blocked: ${source} Supabase project cannot be identified`);

  const identity = isSupabase
    ? `supabase:${projectRef}:${database}`
    : `postgres:${host}:${url.port || '5432'}:${database}:${username}`;
  return {
    identity,
    public: {
      type: isSupabase ? 'supabase-postgresql' : 'postgresql',
      source,
      fingerprint: fingerprint(identity),
    },
    url,
  };
}

function sqliteTarget(cwd) {
  const path = resolve(serverRoot(cwd), 'prisma/dev.db');
  const identity = `sqlite:${path.toLowerCase()}`;
  return { identity, public: { type: 'local-sqlite', source: 'prisma/dev.db', fingerprint: fingerprint(identity) } };
}

export function describeDatabaseTarget(targetKind = 'runtime', env = process.env, cwd = process.cwd()) {
  if (!TARGET_KINDS.has(targetKind)) throw new Error(`Unknown database target kind: ${targetKind}`);
  if (targetKind === 'sqlite') return sqliteTarget(cwd).public;
  if (targetKind === 'local-postgres-test') {
    const target = postgresTarget(env.PG_TEST_URL, 'PG_TEST_URL');
    const host = target.url.hostname.toLowerCase();
    const database = decodeURIComponent(target.url.pathname.slice(1));
    if (!['127.0.0.1', 'localhost', '[::1]', '::1'].includes(host) || !/test/i.test(database)) {
      throw new Error('Database write blocked: PG_TEST_URL must identify a localhost test database');
    }
    return target.public;
  }

  const runtime = postgresTarget(env.DATABASE_URL, 'DATABASE_URL');
  if (targetKind === 'runtime') return runtime.public;
  if (!env.DIRECT_URL) return { ...runtime.public, source: 'DATABASE_URL fallback' };

  const migration = postgresTarget(env.DIRECT_URL, 'DIRECT_URL');
  if (migration.identity !== runtime.identity) {
    throw new Error('Database write blocked: DATABASE_URL and DIRECT_URL identify different database targets');
  }
  return migration.public;
}

export function assertDatabaseWriteAuthorized(action, targetKind = 'runtime', options = {}) {
  const { env = process.env, cwd = process.cwd(), loadEnvironment = env === process.env } = options;
  if (loadEnvironment) loadProjectEnvironment(cwd);
  const target = describeDatabaseTarget(targetKind, env, cwd);
  const environment = String(env.OVL_DB_ENVIRONMENT ?? '').trim().toLowerCase();
  const authorizedAction = String(env.OVL_DB_WRITE_ACTION ?? '').trim();
  const authorizedTarget = String(env.OVL_DB_TARGET_FINGERPRINT ?? '').trim().toLowerCase();

  if (String(env.NODE_ENV ?? '').trim().toLowerCase() === 'production' || environment === 'production') {
    throw new Error('Database write blocked: Production targets are not authorized by this local guard');
  }
  if (!ALLOWED_ENVIRONMENTS.has(environment)) {
    throw new Error(`Database write blocked: set OVL_DB_ENVIRONMENT to development, test or staging after verifying ${target.fingerprint}`);
  }
  if (targetKind === 'local-postgres-test' && environment !== 'test') {
    throw new Error('Database write blocked: a local PostgreSQL test target requires OVL_DB_ENVIRONMENT=test');
  }
  if (targetKind === 'sqlite' && !['development', 'test'].includes(environment)) {
    throw new Error('Database write blocked: local SQLite permits only development or test');
  }
  if (authorizedAction !== action) {
    throw new Error(`Database write blocked: set OVL_DB_WRITE_ACTION=${action} for this command`);
  }
  if (authorizedTarget !== target.fingerprint.toLowerCase()) {
    throw new Error(`Database write blocked: set OVL_DB_TARGET_FINGERPRINT=${target.fingerprint} after verifying the intended target`);
  }
  return { action, environment, target };
}

const invokedDirectly = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  try {
    const [command, first, second] = process.argv.slice(2);
    if (command === 'inspect') {
      loadProjectEnvironment();
      console.log(JSON.stringify(describeDatabaseTarget(first ?? 'runtime'), null, 2));
    } else if (command === 'authorize') {
      const result = assertDatabaseWriteAuthorized(first ?? '', second ?? 'runtime');
      console.log(JSON.stringify({ status: 'AUTHORIZED', ...result }, null, 2));
    } else {
      throw new Error('Usage: node scripts/database-write-guard.mjs inspect <target-kind> | authorize <action> <target-kind>');
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Database write blocked');
    process.exitCode = 1;
  }
}
