import test from 'node:test';
import assert from 'node:assert/strict';
import { assertDatabaseWriteAuthorized, describeDatabaseTarget } from './database-write-guard.mjs';

const runtimeUrl = 'postgresql://postgres.round2dev:dummy-password@pooler.example.supabase.com:5432/postgres';
const directUrl = 'postgresql://postgres.round2dev:dummy-password@db.round2dev.supabase.co:5432/postgres';
const otherUrl = 'postgresql://postgres.otherproject:dummy-password@pooler.example.supabase.com:5432/postgres';

const base = { DATABASE_URL: runtimeUrl };
const options = (env) => ({ env, loadEnvironment: false, cwd: process.cwd() });

test('fails closed without explicit environment, action and target authorization', () => {
  assert.throws(() => assertDatabaseWriteAuthorized('seed', 'runtime', options({ ...base })), /OVL_DB_ENVIRONMENT/);
});

test('rejects Production even when action and target match', () => {
  const target = describeDatabaseTarget('runtime', base);
  const env = { ...base, NODE_ENV: 'production', OVL_DB_ENVIRONMENT: 'development', OVL_DB_WRITE_ACTION: 'seed', OVL_DB_TARGET_FINGERPRINT: target.fingerprint };
  assert.throws(() => assertDatabaseWriteAuthorized('seed', 'runtime', options(env)), /Production/);
});

test('requires the exact command action and redacted target fingerprint', () => {
  const target = describeDatabaseTarget('runtime', base);
  const env = { ...base, OVL_DB_ENVIRONMENT: 'development', OVL_DB_WRITE_ACTION: 'migrate', OVL_DB_TARGET_FINGERPRINT: target.fingerprint };
  assert.throws(() => assertDatabaseWriteAuthorized('seed', 'runtime', options(env)), /OVL_DB_WRITE_ACTION=seed/);
  assert.throws(() => assertDatabaseWriteAuthorized('migrate', 'runtime', options({ ...env, OVL_DB_TARGET_FINGERPRINT: 'sha256:wrongtarget' })), /OVL_DB_TARGET_FINGERPRINT/);
});

test('authorizes a verified non-Production target without exposing its URL', () => {
  const target = describeDatabaseTarget('runtime', base);
  const env = { ...base, OVL_DB_ENVIRONMENT: 'development', OVL_DB_WRITE_ACTION: 'seed', OVL_DB_TARGET_FINGERPRINT: target.fingerprint };
  const result = assertDatabaseWriteAuthorized('seed', 'runtime', options(env));
  assert.equal(result.environment, 'development');
  assert.equal(result.target.type, 'supabase-postgresql');
  assert.doesNotMatch(JSON.stringify(result), /dummy-password|round2dev|pooler\.example/);
});

test('accepts Direct and runtime URLs only when they identify the same Supabase project', () => {
  assert.equal(describeDatabaseTarget('migration', { DATABASE_URL: runtimeUrl, DIRECT_URL: directUrl }).type, 'supabase-postgresql');
  assert.throws(() => describeDatabaseTarget('migration', { DATABASE_URL: runtimeUrl, DIRECT_URL: otherUrl }), /different database targets/);
});

test('local PostgreSQL import requires a localhost test database and test environment', () => {
  const local = { PG_TEST_URL: 'postgresql://tester:dummy@127.0.0.1:5432/ovl111_test' };
  const target = describeDatabaseTarget('local-postgres-test', local);
  const authorized = { ...local, OVL_DB_ENVIRONMENT: 'test', OVL_DB_WRITE_ACTION: 'import-local', OVL_DB_TARGET_FINGERPRINT: target.fingerprint };
  assert.equal(assertDatabaseWriteAuthorized('import-local', 'local-postgres-test', options(authorized)).environment, 'test');
  assert.throws(() => describeDatabaseTarget('local-postgres-test', { PG_TEST_URL: otherUrl }), /localhost test database/);
});
