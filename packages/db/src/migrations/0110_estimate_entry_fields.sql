-- Estimates per the 2026-12-14 meeting and Rony's estimate document: New/Exchange per line,
-- a discount kept as % or Taka, VAT, and an attachment. Additive only; existing estimates keep
-- their values (every line New, discounts as %, no VAT, no attachment).
CREATE TYPE "estimate_discount_type" AS ENUM ('percent', 'amount');

ALTER TABLE "estimate" ADD COLUMN IF NOT EXISTS "discount_type" "estimate_discount_type" DEFAULT 'percent' NOT NULL;
ALTER TABLE "estimate" ADD COLUMN IF NOT EXISTS "vat" numeric(10, 2) DEFAULT '0' NOT NULL;
ALTER TABLE "estimate" ADD COLUMN IF NOT EXISTS "attachment_url" text;
ALTER TABLE "estimate" ADD COLUMN IF NOT EXISTS "attachment_name" varchar(255);

ALTER TABLE "estimate_item" ADD COLUMN IF NOT EXISTS "cylinder_sale_mode" "cylinder_sale_mode" DEFAULT 'new' NOT NULL;
ALTER TABLE "estimate_item" ADD COLUMN IF NOT EXISTS "new_unit_price" numeric(10, 2);
ALTER TABLE "estimate_item" ADD COLUMN IF NOT EXISTS "exchange_credit_amount" numeric(10, 2) DEFAULT '0' NOT NULL;
