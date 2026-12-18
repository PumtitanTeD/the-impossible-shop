// Read-only consistency audit. Usage: node scripts/audit-database.mjs [path-to-db]
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(import.meta.url);
const Database = require('better-sqlite3');
const path = resolve(process.argv[2] ?? 'prisma/dev.db');
const db = new Database(path, { readonly: true, fileMustExist: true });

const count = (sql) => db.prepare(sql).get().count;
let walletLedgerSequenceMismatch = 0;
const walletRunningBalance = new Map();
for (const row of db.prepare('SELECT walletUserId, delta, balanceBefore, balanceAfter FROM WalletTransaction ORDER BY rowid').iterate()) {
  const before = walletRunningBalance.get(row.walletUserId) ?? 0;
  const after = before + row.delta;
  if (after !== row.balanceAfter || (row.balanceBefore !== null && row.balanceBefore !== before)) walletLedgerSequenceMismatch++;
  walletRunningBalance.set(row.walletUserId, after);
}
let ownershipChainMismatch = 0;
const lastOwner = new Map();
for (const row of db.prepare('SELECT productId, fromUserId, toUserId FROM OwnershipEvent ORDER BY productId, createdAt, rowid').iterate()) {
  const expected = lastOwner.get(row.productId) ?? null;
  if (row.fromUserId !== expected) ownershipChainMismatch++;
  lastOwner.set(row.productId, row.toUserId);
}
const findings = {
  database: path,
  integrity: db.pragma('integrity_check', { simple: true }),
  foreignKeyViolations: db.pragma('foreign_key_check').length,
  counts: {
    users: count('SELECT count(*) count FROM User'),
    products: count('SELECT count(*) count FROM Product'),
    wallets: count('SELECT count(*) count FROM Wallet'),
    ledger: count('SELECT count(*) count FROM WalletTransaction'),
    purchases: count('SELECT count(*) count FROM Purchase'),
    ownershipEvents: count('SELECT count(*) count FROM OwnershipEvent'),
    migrations: count('SELECT count(*) count FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL'),
  },
  indexes: count("SELECT count(*) count FROM sqlite_master WHERE type='index'"),
  ledgerImmutableTriggers: count("SELECT count(*) count FROM sqlite_master WHERE type='trigger' AND name IN ('WalletTransaction_no_update','WalletTransaction_no_delete')"),
  negativeWallets: count('SELECT count(*) count FROM Wallet WHERE balance < 0 OR balance > 2147483647'),
  walletLedgerMismatch: count(`SELECT count(*) count FROM Wallet w
    WHERE w.balance != coalesce((SELECT sum(t.delta) FROM WalletTransaction t WHERE t.walletUserId=w.userId), 0)`),
  productOwnerHistoryMismatch: count(`SELECT count(*) count FROM Product p WHERE
    NOT EXISTS (SELECT 1 FROM OwnershipEvent e WHERE e.productId=p.id)
    OR p.ownerId != (SELECT e.toUserId FROM OwnershipEvent e WHERE e.productId=p.id ORDER BY e.createdAt DESC, e.rowid DESC LIMIT 1)`),
  ownershipChainMismatch,
  walletLedgerSequenceMismatch,
  activeListingMismatch: count(`SELECT count(*) count FROM Listing l JOIN Product p ON p.id=l.productId
    WHERE l.status='ACTIVE' AND (l.sellerId!=p.ownerId OR p.status!='ACTIVE')`),
  purchaseLedgerMismatch: count(`SELECT count(*) count FROM Purchase p WHERE
    (SELECT count(*) FROM WalletTransaction t WHERE t.purchaseId=p.id)!=2
    OR (SELECT coalesce(sum(t.delta),0) FROM WalletTransaction t WHERE t.purchaseId=p.id)!=0
    OR (SELECT count(*) FROM OwnershipEvent e WHERE e.purchaseId=p.id)!=1`),
  adminLedgerAuditMismatch: count(`SELECT count(*) count FROM WalletTransaction t WHERE t.kind LIKE 'ADMIN_%' AND
    (t.adminActorId IS NULL OR t.balanceBefore IS NULL OR t.balanceAfter!=t.balanceBefore+t.delta
      OR NOT EXISTS (SELECT 1 FROM AdminAuditLog a WHERE a.action='ADJUST_WALLET' AND a.targetId=t.walletUserId AND a.details LIKE '%' || t.id || '%'))`),
  duplicateIdempotencyHashes: count(`SELECT count(*) count FROM (SELECT idempotencyKeyHash FROM WalletTransaction
    WHERE idempotencyKeyHash IS NOT NULL GROUP BY idempotencyKeyHash HAVING count(*)>1)`),
};
db.close();
console.log(JSON.stringify(findings, null, 2));
if (findings.integrity !== 'ok' || findings.foreignKeyViolations || findings.ledgerImmutableTriggers !== 2 || findings.negativeWallets ||
  Object.entries(findings).some(([key, value]) => key.endsWith('Mismatch') && value !== 0) || findings.duplicateIdempotencyHashes) process.exitCode = 1;
