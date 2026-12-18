import assert from 'node:assert/strict';
import { test } from 'node:test';
import { migrationPlan } from './migrate-production.mjs';
import { describeDatabaseTarget } from './database-write-guard.mjs';

const runtime = 'postgresql://postgres.prodref:password@pooler.supabase.com:5432/postgres';
const direct = 'postgresql://postgres:password@db.prodref.supabase.co:5432/postgres';
const fingerprint = describeDatabaseTarget('runtime', { DATABASE_URL: runtime }).fingerprint;
const base = { NODE_ENV: 'production', OVL_DB_ENVIRONMENT: 'production', PRODUCTION_DATABASE_URL: runtime, PRODUCTION_DIRECT_URL: direct, OVL_PRODUCTION_DB_FINGERPRINT: fingerprint, OVL_DEVELOPMENT_DB_FINGERPRINT: 'sha256:ffffffffffff' };

test('Production migration requires explicit target identity and action', () => {
  assert.throws(() => migrationPlan({ ...base, PRODUCTION_DIRECT_URL: '' }), /PRODUCTION_DIRECT_URL/);
  assert.throws(() => migrationPlan({ ...base, PRODUCTION_DIRECT_URL: 'postgresql://postgres:password@db.otherref.supabase.co:5432/postgres' }), /different database targets|do not match/);
  assert.throws(() => migrationPlan(base), /authorization/);
  assert.equal(migrationPlan({ ...base, OVL_PRODUCTION_MIGRATION_CONFIRM: 'DEPLOY_SCHEMA_TO_EMPTY_PRODUCTION' }).fingerprint, fingerprint);
});
