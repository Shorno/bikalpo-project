-- Admin Inventory Rules (client's rules table): per product type.
ALTER TABLE "product_type_rule_setting" ADD COLUMN IF NOT EXISTS "variant_attributes" jsonb DEFAULT '[]'::jsonb NOT NULL;
ALTER TABLE "product_type_rule_setting" ADD COLUMN IF NOT EXISTS "inventory_units" jsonb DEFAULT '[]'::jsonb NOT NULL;
ALTER TABLE "product_type_rule_setting" ADD COLUMN IF NOT EXISTS "loose_units" jsonb DEFAULT '[]'::jsonb NOT NULL;
ALTER TABLE "product_type_rule_setting" ADD COLUMN IF NOT EXISTS "minimum_order_basis" jsonb DEFAULT '["unit"]'::jsonb NOT NULL;
ALTER TABLE "product_type_rule_setting" ADD COLUMN IF NOT EXISTS "delivery_charge_basis" varchar(20) DEFAULT 'inventory' NOT NULL;

-- Keep today's behaviour: loose only where it was available, minimum order
-- only where it was available, LPG's Type and Size variant list.
UPDATE "product_type_rule_setting" SET "loose_units" = '["kg"]'::jsonb
  WHERE "inventory_loose_unit_available" AND "loose_units" = '[]'::jsonb;
UPDATE "product_type_rule_setting" SET "minimum_order_basis" = '[]'::jsonb
  WHERE NOT "minimum_order_available";
UPDATE "product_type_rule_setting" r SET "variant_attributes" = '["Type","Size"]'::jsonb
  FROM "product_type" t
  WHERE t.id = r.product_type_id AND t.slug = 'lpg' AND r."variant_attributes" = '[]'::jsonb;
UPDATE "product_type_rule_setting" r SET "inventory_units" = '["cyl"]'::jsonb
  FROM "product_type" t
  WHERE t.id = r.product_type_id AND t.slug = 'lpg' AND r."inventory_units" = '[]'::jsonb;
