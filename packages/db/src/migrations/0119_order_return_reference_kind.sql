-- How a buyer return was made (client rules case 5): from an invoice, from an
-- order, or with no reference. NULL on older rows = invoice.
ALTER TABLE "order_return" ADD COLUMN IF NOT EXISTS "reference_kind" varchar(10);
