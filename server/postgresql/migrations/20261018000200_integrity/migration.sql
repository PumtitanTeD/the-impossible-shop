-- PostgreSQL equivalents of SQLite-only checks and immutable ledger triggers.
-- This history is independent from prisma/migrations.
ALTER TABLE "Wallet" ADD CONSTRAINT "Wallet_balance_range_check"
  CHECK ("balance" BETWEEN 0 AND 2147483647);
ALTER TABLE "Listing" ADD CONSTRAINT "Listing_positive_price_check"
  CHECK ("price" > 0);
ALTER TABLE "Purchase" ADD CONSTRAINT "Purchase_positive_price_check"
  CHECK ("price" > 0);
ALTER TABLE "Review" ADD CONSTRAINT "Review_rating_range_check"
  CHECK ("rating" BETWEEN 1 AND 5);
ALTER TABLE "WalletTransaction" ADD CONSTRAINT "WalletTransaction_balance_range_check"
  CHECK ("balanceAfter" >= 0 AND ("balanceBefore" IS NULL OR "balanceBefore" >= 0));
ALTER TABLE "WalletTransaction" ADD CONSTRAINT "WalletTransaction_admin_adjustment_check"
  CHECK (
    "kind" NOT IN ('ADMIN_REWARD', 'ADMIN_COMPENSATION', 'ADMIN_CREDIT_ADJUSTMENT', 'ADMIN_DEBIT_ADJUSTMENT')
    OR (
      "adminActorId" IS NOT NULL AND "balanceBefore" IS NOT NULL
      AND "reason" IS NOT NULL AND length(btrim("reason")) BETWEEN 5 AND 500
      AND "idempotencyKeyHash" IS NOT NULL AND "requestHash" IS NOT NULL
      AND "delta" <> 0 AND "balanceAfter" = "balanceBefore" + "delta"
      AND (
        ("kind" = 'ADMIN_DEBIT_ADJUSTMENT' AND "delta" < 0)
        OR ("kind" IN ('ADMIN_REWARD', 'ADMIN_COMPENSATION', 'ADMIN_CREDIT_ADJUSTMENT') AND "delta" > 0)
      )
    )
  );

CREATE FUNCTION "reject_wallet_ledger_mutation"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Wallet ledger is append-only';
END;
$$;

CREATE TRIGGER "WalletTransaction_no_update"
BEFORE UPDATE ON "WalletTransaction"
FOR EACH ROW EXECUTE FUNCTION "reject_wallet_ledger_mutation"();
CREATE TRIGGER "WalletTransaction_no_delete"
BEFORE DELETE ON "WalletTransaction"
FOR EACH ROW EXECUTE FUNCTION "reject_wallet_ledger_mutation"();
