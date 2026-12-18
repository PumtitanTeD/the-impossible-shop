// Requires an existing localhost PostgreSQL test DB and PG_TEST_URL.
// Usage: node postgresql/scripts/verify-postgres.mjs <ignored export directory>
import { readFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { TABLES } from './transfer-model.mjs';
import { localPgEnvironment, runLocal } from './local-target.mjs';

const directory = resolve(process.argv[2] ?? 'backups/postgresql-transfer');
const backupRoot = resolve('backups');
if (directory !== backupRoot && !directory.startsWith(`${backupRoot}${sep}`)) throw new Error('Transfer directory must be under ignored backups');
const manifest = JSON.parse(readFileSync(resolve(directory, 'transfer-manifest.json'), 'utf8'));
if (manifest.format !== 'OVL111-postgres-transfer-v1') throw new Error('Unexpected transfer manifest');
const env = localPgEnvironment();
const fields = [
  `'counts', json_build_object(${TABLES.map((table) => `'${table}', (SELECT count(*) FROM "${table}")`).join(', ')})`,
  `'walletLedgerMismatch', (SELECT count(*) FROM "Wallet" w WHERE w."balance" != coalesce((SELECT sum(t."delta") FROM "WalletTransaction" t WHERE t."walletUserId"=w."userId"),0))`,
  `'negativeWallets', (SELECT count(*) FROM "Wallet" WHERE "balance"<0)`,
  `'productOwnerHistoryMismatch', (SELECT count(*) FROM "Product" p WHERE NOT EXISTS (SELECT 1 FROM "OwnershipEvent" e WHERE e."productId"=p."id") OR p."ownerId" != (SELECT e."toUserId" FROM "OwnershipEvent" e WHERE e."productId"=p."id" ORDER BY e."createdAt" DESC,e."id" DESC LIMIT 1))`,
  `'ownershipChainMismatch', (SELECT count(*) FROM (SELECT "fromUserId",row_number() OVER (PARTITION BY "productId" ORDER BY "createdAt","id") rn,lag("toUserId") OVER (PARTITION BY "productId" ORDER BY "createdAt","id") prior FROM "OwnershipEvent") e WHERE (rn=1 AND "fromUserId" IS NOT NULL) OR (rn>1 AND "fromUserId" IS DISTINCT FROM prior))`,
  `'walletLedgerSequenceMismatch', (SELECT count(*) FROM (SELECT "balanceAfter",sum("delta") OVER (PARTITION BY "walletUserId" ORDER BY "createdAt","id" ROWS UNBOUNDED PRECEDING) calculated FROM "WalletTransaction") t WHERE t."balanceAfter"!=t.calculated)`,
  `'activeListingMismatch', (SELECT count(*) FROM "Listing" l JOIN "Product" p ON p."id"=l."productId" WHERE l."status"='ACTIVE' AND (l."sellerId"!=p."ownerId" OR p."status"!='ACTIVE'))`,
  `'purchaseLedgerMismatch', (SELECT count(*) FROM "Purchase" p WHERE (SELECT count(*) FROM "WalletTransaction" t WHERE t."purchaseId"=p."id")!=2 OR (SELECT coalesce(sum(t."delta"),0) FROM "WalletTransaction" t WHERE t."purchaseId"=p."id")!=0 OR (SELECT count(*) FROM "OwnershipEvent" e WHERE e."purchaseId"=p."id")!=1)`,
  `'adminLedgerAuditMismatch', (SELECT count(*) FROM "WalletTransaction" t WHERE t."kind" LIKE 'ADMIN_%' AND (t."adminActorId" IS NULL OR t."balanceBefore" IS NULL OR t."balanceAfter"!=t."balanceBefore"+t."delta" OR NOT EXISTS (SELECT 1 FROM "AdminAuditLog" a WHERE a."action"='ADJUST_WALLET' AND a."targetId"=t."walletUserId" AND position(t."id" in a."details")>0)))`,
  `'duplicateIdempotencyHashes', (SELECT count(*) FROM (SELECT "idempotencyKeyHash" FROM "WalletTransaction" WHERE "idempotencyKeyHash" IS NOT NULL GROUP BY "idempotencyKeyHash" HAVING count(*)>1) d)`,
  `'unvalidatedForeignKeys', (SELECT count(*) FROM pg_constraint WHERE contype='f' AND NOT convalidated)`,
];
const sql = `SELECT json_build_object(${fields.join(', ')})::text`;
const output = runLocal('psql', ['-X', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-c', sql], env);
const result = JSON.parse(output);
for (const table of TABLES) if (result.counts[table] !== manifest.counts[table]) throw new Error(`PostgreSQL count mismatch for ${table}`);
for (const [name, value] of Object.entries(result)) if (name !== 'counts' && value !== 0) throw new Error(`PostgreSQL integrity check failed: ${name}=${value}`);
console.log(JSON.stringify({ status: 'PASS', tables: TABLES.length, totalRows: manifest.totalRows, checks: Object.fromEntries(Object.entries(result).filter(([name]) => name !== 'counts')) }));
