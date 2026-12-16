-- Supplier Pay (client 2026-12-17): every payment a buyer makes to a supplier gets
-- an automatic bill number, BL-YYMMDD-Serial. Additive only; older payments have none.
ALTER TABLE "payment" ADD COLUMN IF NOT EXISTS "bill_no" varchar(40);
CREATE INDEX IF NOT EXISTS "payment_billNo_idx" ON "payment" ("bill_no");
