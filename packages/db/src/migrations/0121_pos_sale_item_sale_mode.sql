-- POS New / Exchange per cart line (client 2026-12-20, item 18).
ALTER TABLE "warehouse_pos_sale_item" ADD COLUMN IF NOT EXISTS "sale_mode" varchar(20) DEFAULT 'new' NOT NULL;
