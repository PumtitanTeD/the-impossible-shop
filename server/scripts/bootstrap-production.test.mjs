import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canonicalPlan, initialRecords, productionTarget } from './bootstrap-production.mjs';
import { describeDatabaseTarget } from './database-write-guard.mjs';

test('canonical dry-run contains four markets, twenty products and sixteen prices without Demo records', () => {
  const plan = canonicalPlan();
  assert.equal(plan.markets.length, 4);
  assert.equal(plan.products.length, 20);
  assert.equal(plan.listings.length, 16);
  assert.deepEqual(plan.products.map(item => item.id), Array.from({ length: 20 }, (_, index) => `OVL-${String(index + 1).padStart(3, '0')}`));
  for (const listing of plan.listings) assert.equal(listing.price, plan.products.find(item => item.id === listing.productId)?.price);
  const records = initialRecords(plan, 'official-test-id');
  assert.ok(records.products.every(item => item.creatorId === 'official-test-id' && item.ownerId === 'official-test-id'));
  assert.ok(records.listings.every(item => item.sellerId === 'official-test-id'));
  assert.deepEqual(records.listings.map(item => [item.productId, item.price]), plan.listings.map(item => [item.productId, item.price]));
});

test('production target fails closed without explicit identity and separate development fingerprint', () => {
  const url = 'postgresql://postgres.prodref:password@pooler.supabase.com:5432/postgres';
  const base = { NODE_ENV: 'production', OVL_DB_ENVIRONMENT: 'production', PRODUCTION_DATABASE_URL: url };
  assert.throws(() => productionTarget(base), /fingerprint/);
  const expected = describeDatabaseTarget('runtime', { DATABASE_URL: url }).fingerprint;
  const first = productionTarget({ ...base, OVL_PRODUCTION_DB_FINGERPRINT: expected, OVL_DEVELOPMENT_DB_FINGERPRINT: 'sha256:ffffffffffff' });
  assert.match(first.fingerprint, /^sha256:[a-f0-9]{12}$/);
  assert.throws(() => productionTarget({ ...base, OVL_PRODUCTION_DB_FINGERPRINT: first.fingerprint, OVL_DEVELOPMENT_DB_FINGERPRINT: first.fingerprint }), /shared/);
});
