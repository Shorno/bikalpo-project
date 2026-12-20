-- Delivery switch on the retailer POS (client 2026-12-20). Additive only.
ALTER TABLE "warehouse_pos_sale" ADD COLUMN IF NOT EXISTS "delivery_charge" numeric(12, 2) DEFAULT '0' NOT NULL;
