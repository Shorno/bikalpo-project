-- Returns (client 2026-12-18): the owner can cancel an undelivered invoice as a
-- full return without a rider. Order lines count returned units so the order can
-- still finish; a return row names the invoice it returns. Additive only.
ALTER TABLE "order_item" ADD COLUMN IF NOT EXISTS "returned_qty" integer DEFAULT 0 NOT NULL;
ALTER TABLE "order_return" ADD COLUMN IF NOT EXISTS "invoice_id" integer REFERENCES "invoice"("id") ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS "orderReturn_invoiceId_idx" ON "order_return" ("invoice_id");
