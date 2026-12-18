// Manual-only migration path. The A02 local write guard stays unchanged.
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import readline from 'node:readline/promises';
import { productionTarget } from './bootstrap-production.mjs';
import { describeDatabaseTarget } from './database-write-guard.mjs';

const serverRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const confirmation = 'DEPLOY_SCHEMA_TO_EMPTY_PRODUCTION';

export function migrationPlan(env = process.env, requireConfirmation = true) {
  const runtime = productionTarget(env);
  if (!env.PRODUCTION_DIRECT_URL) throw new Error('PRODUCTION_DIRECT_URL is required for Production migrations');
  const direct = describeDatabaseTarget('migration', { DATABASE_URL: env.PRODUCTION_DATABASE_URL, DIRECT_URL: env.PRODUCTION_DIRECT_URL });
  if (!new URL(env.PRODUCTION_DIRECT_URL).password) throw new Error('Production migration target requires explicit database credentials');
  if (runtime.fingerprint !== direct.fingerprint) throw new Error('Production runtime and migration targets do not match');
  if (requireConfirmation && env.OVL_PRODUCTION_MIGRATION_CONFIRM !== confirmation) throw new Error('Explicit Production migration authorization is required');
  return { fingerprint: runtime.fingerprint, directUrl: env.PRODUCTION_DIRECT_URL };
}

function migrationNames() {
  return readdirSync(resolve(serverRoot, 'postgresql/migrations'), { withFileTypes: true })
    .filter(item => item.isDirectory() && /^\d+_/.test(item.name))
    .map(item => item.name).sort();
}

async function main() {
  const mode = process.argv[2];
  if (!['--dry-run', '--apply'].includes(mode)) throw new Error('Use --dry-run or --apply');
  const migrations = migrationNames();
  if (!migrations.length) throw new Error('No Production migrations found');
  if (mode === '--dry-run') {
    const target = process.env.PRODUCTION_DATABASE_URL || process.env.PRODUCTION_DIRECT_URL ? migrationPlan(process.env, false).fingerprint : 'NOT_CONFIGURED';
    console.log(JSON.stringify({ migrations, target, databaseConnected: false, migrationExecuted: false }, null, 2));
    return;
  }
  const target = migrationPlan();
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const typed = (await rl.question(`Migrate empty Production target ${target.fingerprint}? Type the fingerprint: `)).trim().toLowerCase();
    if (typed !== target.fingerprint) throw new Error('Production migration confirmation did not match');
  } finally { rl.close(); }

  // Read-only preflight. Reject a populated public schema instead of baselining
  // or attempting to reconcile Development tables with a fresh Production DB.
  const { Client } = await import('pg');
  const { configuredPostgresUrl } = await import('../dist/src/database-url.js');
  const client = new Client({ connectionString: configuredPostgresUrl(target.directUrl), connectionTimeoutMillis: 10_000 });
  try {
    await client.connect();
    const existing = await client.query("SELECT tablename FROM pg_catalog.pg_tables WHERE schemaname = 'public' LIMIT 1");
    if (existing.rowCount) throw new Error('Production public schema is not empty; migration refused');
  } finally { await client.end().catch(() => {}); }

  const childEnv = { ...process.env };
  delete childEnv.DATABASE_URL;
  delete childEnv.DIRECT_URL;
  const result = spawnSync(process.execPath, [resolve(serverRoot, 'node_modules/prisma/build/index.js'), 'migrate', 'deploy', '--config', 'prisma.production.config.ts'], {
    cwd: serverRoot, env: childEnv, stdio: 'inherit', windowsHide: true,
  });
  if (result.error || result.status !== 0) throw new Error('Production migration failed; inspect the database before any retry or bootstrap');
  console.log('Production schema migration completed; verify migration status before bootstrap.');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(error => { console.error(error instanceof Error ? error.message : 'Migration blocked'); process.exitCode = 1; });
