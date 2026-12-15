-- The Invoicing page (client 2026-12-14): the seller can attach proof files (PDF / photo)
-- to the invoice it generates. Additive only; existing invoices have none.
ALTER TABLE "invoice" ADD COLUMN IF NOT EXISTS "proofs" jsonb;
