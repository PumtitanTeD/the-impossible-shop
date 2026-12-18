import { TABLES, normalize } from './transfer-model.mjs';
import { readTransfer } from './transfer-input.mjs';
import { connect, postgresClient } from './supabase-connection.mjs';
import { assertMigrationHistory } from './migration-history.mjs';

const live = process.argv.includes('--live');
const transfer = live ? null : readTransfer(process.argv[2]);
const client = postgresClient();
const canonicalRows = (rows, fields) => rows.map((row) => JSON.stringify(fields.map(({ name, type }) => normalize(row[name], type)))).sort();
const checks = {
  negativeWallets: 'SELECT count(*)::int n FROM "Wallet" WHERE "balance" < 0',
  walletLedgerMismatch: 'SELECT count(*)::int n FROM "Wallet" w WHERE w."balance" != coalesce((SELECT sum(t."delta") FROM "WalletTransaction" t WHERE t."walletUserId"=w."userId"),0)',
  productOwnerHistoryMismatch: 'SELECT count(*)::int n FROM "Product" p WHERE NOT EXISTS (SELECT 1 FROM "OwnershipEvent" e WHERE e."productId"=p."id") OR p."ownerId" != (SELECT e."toUserId" FROM "OwnershipEvent" e WHERE e."productId"=p."id" ORDER BY e."createdAt" DESC,e."id" DESC LIMIT 1)',
  ownershipChainMismatch: 'SELECT count(*)::int n FROM (SELECT "fromUserId",row_number() OVER (PARTITION BY "productId" ORDER BY "createdAt","id") rn,lag("toUserId") OVER (PARTITION BY "productId" ORDER BY "createdAt","id") prior FROM "OwnershipEvent") e WHERE (rn=1 AND "fromUserId" IS NOT NULL) OR (rn>1 AND "fromUserId" IS DISTINCT FROM prior)',
  walletLedgerSequenceMismatch: 'SELECT count(*)::int n FROM (SELECT "balanceAfter",sum("delta") OVER (PARTITION BY "walletUserId" ORDER BY "createdAt","id" ROWS UNBOUNDED PRECEDING) calculated FROM "WalletTransaction") t WHERE t."balanceAfter"!=t.calculated',
  activeListingMismatch: 'SELECT count(*)::int n FROM "Listing" l JOIN "Product" p ON p."id"=l."productId" WHERE l."status"=\'ACTIVE\' AND (l."sellerId"!=p."ownerId" OR p."status"!=\'ACTIVE\')',
  purchaseLedgerMismatch: 'SELECT count(*)::int n FROM "Purchase" p WHERE (SELECT count(*) FROM "WalletTransaction" t WHERE t."purchaseId"=p."id")!=2 OR (SELECT coalesce(sum(t."delta"),0) FROM "WalletTransaction" t WHERE t."purchaseId"=p."id")!=0 OR (SELECT count(*) FROM "OwnershipEvent" e WHERE e."purchaseId"=p."id")!=1',
  adminLedgerAuditMismatch: 'SELECT count(*)::int n FROM "WalletTransaction" t WHERE t."kind" LIKE \'ADMIN_%\' AND (t."adminActorId" IS NULL OR t."balanceBefore" IS NULL OR t."balanceAfter"!=t."balanceBefore"+t."delta" OR NOT EXISTS (SELECT 1 FROM "AdminAuditLog" a WHERE a."action"=\'ADJUST_WALLET\' AND a."targetId"=t."walletUserId" AND position(t."id" in a."details")>0))',
  duplicateIdempotencyHashes: 'SELECT count(*)::int n FROM (SELECT "idempotencyKeyHash" FROM "WalletTransaction" WHERE "idempotencyKeyHash" IS NOT NULL GROUP BY "idempotencyKeyHash" HAVING count(*)>1) d',
  unvalidatedForeignKeys: "SELECT count(*)::int n FROM pg_constraint c JOIN pg_class r ON r.oid=c.conrelid WHERE c.contype='f' AND NOT c.convalidated AND r.relname = ANY($1::text[])",
  tablesWithoutRls: "SELECT count(*)::int n FROM pg_class c JOIN pg_namespace s ON s.oid=c.relnamespace WHERE s.nspname='public' AND c.relname = ANY($1::text[]) AND NOT c.relrowsecurity",
  exposedTableGrants: "SELECT count(*)::int n FROM information_schema.role_table_grants WHERE table_schema='public' AND table_name = ANY($1::text[]) AND grantee IN ('anon','authenticated')",
};

try {
  await connect(client);
  await assertMigrationHistory(client);
  await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
  if (transfer) {
    for (const table of TABLES) {
      const targetRows = (await client.query(`SELECT * FROM "${table}"`)).rows;
      const fields = transfer.columns.get(table);
      if (targetRows.length !== transfer.manifest.counts[table]) throw new Error(`Count mismatch in ${table}`);
      const expected = canonicalRows(transfer.tables[table], fields);
      const actual = canonicalRows(targetRows, fields);
      if (expected.some((value, index) => value !== actual[index])) throw new Error(`Data mismatch in ${table}`);
    }
  }
  const results = {};
  for (const [name, sql] of Object.entries(checks)) {
    const result = await client.query(sql, ['unvalidatedForeignKeys', 'tablesWithoutRls', 'exposedTableGrants'].includes(name) ? [TABLES] : []);
    results[name] = result.rows[0].n;
    if (results[name] !== 0) throw new Error(`Integrity check ${name} failed: ${results[name]}`);
  }
  await client.query('COMMIT');
  console.log(JSON.stringify({ status: 'PASS', mode: live ? 'live-integrity' : 'cutover-exact-match', ...(transfer ? { sourceAndTargetRowsMatched: Object.values(transfer.manifest.counts).reduce((n, value) => n + value, 0) } : {}), tables: TABLES.length, checks: results }));
} catch (error) {
  await client.query('ROLLBACK').catch(() => {});
  throw error;
} finally {
  await client.end().catch(() => {});
}
