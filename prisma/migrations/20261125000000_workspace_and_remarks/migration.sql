ALTER TABLE "UserProfile" ADD COLUMN "workspaceInitialized" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "LedgerTransaction" ADD COLUMN "remarks" TEXT;

ALTER TABLE "BankAccount" ADD CONSTRAINT "BankAccount_balancePaise_nonnegative" CHECK ("balancePaise" BETWEEN 0 AND 9007199254740991);
ALTER TABLE "LedgerEntry" ADD CONSTRAINT "LedgerEntry_amountPaise_valid" CHECK ("amountPaise" BETWEEN -9007199254740991 AND 9007199254740991 AND "amountPaise" <> 0);
ALTER TABLE "LedgerTransaction" ADD CONSTRAINT "LedgerTransaction_status_supported"
  CHECK ("status" IN ('Received', 'Processing', 'Pending', 'Successful', 'Failed', 'Reversed'));
ALTER TABLE "PaymentRequest" ADD CONSTRAINT "PaymentRequest_status_supported"
  CHECK ("status" IN ('RECEIVED', 'PROCESSING', 'PENDING', 'SUCCESSFUL', 'FAILED', 'REVERSED'));

DO $$
DECLARE
  account_row RECORD;
  opening_id TEXT;
  entry_id TEXT;
BEGIN
  FOR account_row IN
    SELECT a.* FROM "BankAccount" a
    WHERE a."balancePaise" > 0
      AND NOT EXISTS (SELECT 1 FROM "LedgerEntry" e WHERE e."accountId" = a."id")
  LOOP
    opening_id := 'opening-' || md5(account_row."id");
    INSERT INTO "LedgerTransaction" ("id", "userId", "reference", "idempotencyKey", "status", "mode", "category", "description", "createdAt")
    VALUES (opening_id, account_row."userId", 'OPEN-' || md5(account_row."id"), 'opening-' || account_row."id", 'Successful', 'Own transfer', 'Opening balance', 'Opening demo balance', account_row."createdAt")
    ON CONFLICT DO NOTHING;
    entry_id := md5(opening_id || '-account');
    INSERT INTO "LedgerEntry" ("id", "transactionId", "accountId", "amountPaise", "counterparty", "createdAt")
    VALUES (entry_id, opening_id, account_row."id", account_row."balancePaise", NULL, account_row."createdAt")
    ON CONFLICT DO NOTHING;
    INSERT INTO "LedgerEntry" ("id", "transactionId", "accountId", "amountPaise", "counterparty", "createdAt")
    VALUES (md5(opening_id || '-counterparty'), opening_id, NULL, -account_row."balancePaise", 'simulated opening balance', account_row."createdAt")
    ON CONFLICT DO NOTHING;
  END LOOP;
END;
$$;

CREATE FUNCTION bankify_assert_ledger_balanced() RETURNS trigger AS $$
DECLARE
  target_id TEXT;
  balance NUMERIC;
BEGIN
  IF TG_TABLE_NAME = 'LedgerTransaction' THEN
    target_id := COALESCE(NEW."id", OLD."id");
  ELSE
    target_id := COALESCE(NEW."transactionId", OLD."transactionId");
  END IF;
  SELECT COALESCE(SUM("amountPaise"), 0) INTO balance
  FROM "LedgerEntry" WHERE "transactionId" = target_id;
  IF balance <> 0 THEN
    RAISE EXCEPTION 'Ledger transaction % is not balanced', target_id;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER "LedgerEntry_balanced_after_change"
AFTER INSERT OR UPDATE OR DELETE ON "LedgerEntry"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION bankify_assert_ledger_balanced();

CREATE CONSTRAINT TRIGGER "LedgerTransaction_balanced_after_create"
AFTER INSERT ON "LedgerTransaction"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION bankify_assert_ledger_balanced();
