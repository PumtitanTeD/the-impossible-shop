-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_WalletTransaction" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "walletUserId" TEXT NOT NULL,
    "delta" INTEGER NOT NULL,
    "balanceBefore" INTEGER CHECK ("balanceBefore" IS NULL OR "balanceBefore" >= 0),
    "balanceAfter" INTEGER NOT NULL CHECK ("balanceAfter" >= 0),
    "kind" TEXT NOT NULL,
    "purchaseId" TEXT,
    "adminActorId" TEXT,
    "reason" TEXT,
    "referenceId" TEXT,
    "idempotencyKeyHash" TEXT,
    "requestHash" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AdminWallet_adjustment_fields_check" CHECK (
      "kind" NOT IN ('ADMIN_REWARD', 'ADMIN_COMPENSATION', 'ADMIN_CREDIT_ADJUSTMENT', 'ADMIN_DEBIT_ADJUSTMENT')
      OR (
        "adminActorId" IS NOT NULL AND "balanceBefore" IS NOT NULL
        AND "reason" IS NOT NULL AND length(trim("reason")) BETWEEN 5 AND 500
        AND "idempotencyKeyHash" IS NOT NULL AND "requestHash" IS NOT NULL
        AND "delta" <> 0 AND "balanceAfter" = "balanceBefore" + "delta"
        AND (
          ("kind" = 'ADMIN_DEBIT_ADJUSTMENT' AND "delta" < 0)
          OR ("kind" IN ('ADMIN_REWARD', 'ADMIN_COMPENSATION', 'ADMIN_CREDIT_ADJUSTMENT') AND "delta" > 0)
        )
      )
    ),
    CONSTRAINT "WalletTransaction_walletUserId_fkey" FOREIGN KEY ("walletUserId") REFERENCES "Wallet" ("userId") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "WalletTransaction_purchaseId_fkey" FOREIGN KEY ("purchaseId") REFERENCES "Purchase" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "WalletTransaction_adminActorId_fkey" FOREIGN KEY ("adminActorId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_WalletTransaction" ("balanceAfter", "createdAt", "delta", "id", "kind", "purchaseId", "walletUserId") SELECT "balanceAfter", "createdAt", "delta", "id", "kind", "purchaseId", "walletUserId" FROM "WalletTransaction";
DROP TABLE "WalletTransaction";
ALTER TABLE "new_WalletTransaction" RENAME TO "WalletTransaction";
CREATE UNIQUE INDEX "WalletTransaction_idempotencyKeyHash_key" ON "WalletTransaction"("idempotencyKeyHash");
CREATE INDEX "WalletTransaction_walletUserId_createdAt_idx" ON "WalletTransaction"("walletUserId", "createdAt");
CREATE INDEX "WalletTransaction_walletUserId_kind_createdAt_idx" ON "WalletTransaction"("walletUserId", "kind", "createdAt");
CREATE INDEX "WalletTransaction_kind_createdAt_idx" ON "WalletTransaction"("kind", "createdAt");
CREATE INDEX "WalletTransaction_adminActorId_createdAt_idx" ON "WalletTransaction"("adminActorId", "createdAt");
CREATE INDEX "WalletTransaction_referenceId_idx" ON "WalletTransaction"("referenceId");
CREATE INDEX "WalletTransaction_purchaseId_idx" ON "WalletTransaction"("purchaseId");
CREATE TRIGGER "WalletTransaction_no_update" BEFORE UPDATE ON "WalletTransaction"
BEGIN SELECT RAISE(ABORT, 'Wallet ledger is append-only'); END;
CREATE TRIGGER "WalletTransaction_no_delete" BEFORE DELETE ON "WalletTransaction"
BEGIN SELECT RAISE(ABORT, 'Wallet ledger is append-only'); END;
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
