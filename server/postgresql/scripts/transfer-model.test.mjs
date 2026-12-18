import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize, postgresColumns, sqlValue, TABLES } from './transfer-model.mjs';
import { localPgEnvironment } from './local-target.mjs';

test('preparation baseline contains every table and nullable column', () => {
  const columns = postgresColumns();
  assert.equal(columns.size, TABLES.length);
  assert.ok(columns.get('WalletTransaction').some(({ name, type }) => name === 'balanceBefore' && type === 'INTEGER'));
  assert.ok(columns.get('User').some(({ name, type }) => name === 'deletedAt' && type === 'TIMESTAMPTZ(3)'));
});

test('text is escaped for PostgreSQL without losing content', () => {
  assert.equal(sqlValue("An explorer's compass", 'TEXT'), "'An explorer''s compass'");
  assert.equal(sqlValue(null, 'TEXT'), 'NULL');
  assert.throws(() => sqlValue('bad\0text', 'TEXT'));
});

test('timestamps normalize to UTC and ambiguous timestamps are rejected', () => {
  assert.equal(normalize('2026-10-18T07:30:00.123+07:00', 'TIMESTAMPTZ(3)'), '2026-10-18T00:30:00.123Z');
  assert.throws(() => normalize('2026-10-18 00:30:00', 'TIMESTAMPTZ(3)'));
});

test('integer and boolean transformations preserve boundaries', () => {
  assert.equal(sqlValue(2_147_483_647, 'INTEGER'), '2147483647');
  assert.equal(sqlValue(1, 'BOOLEAN'), 'TRUE');
  assert.equal(sqlValue(0, 'BOOLEAN'), 'FALSE');
  assert.throws(() => sqlValue(2_147_483_648, 'INTEGER'));
  assert.throws(() => sqlValue(2, 'BOOLEAN'));
});

test('import target is restricted to a localhost test database', () => {
  const previous = process.env.PG_TEST_URL;
  try {
    process.env.PG_TEST_URL = 'postgresql://user:pass@example.com/ovl111_test';
    assert.throws(() => localPgEnvironment());
    process.env.PG_TEST_URL = 'postgresql://user:pass@127.0.0.1/ovl111_production';
    assert.throws(() => localPgEnvironment());
    process.env.PG_TEST_URL = 'postgresql://user:pass@127.0.0.1/ovl111_test';
    assert.equal(localPgEnvironment().PGDATABASE, 'ovl111_test');
  } finally {
    if (previous === undefined) delete process.env.PG_TEST_URL;
    else process.env.PG_TEST_URL = previous;
  }
});
