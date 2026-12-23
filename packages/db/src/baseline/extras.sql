-- What the old migrations add that src/schema does not describe: checks, special
-- indexes, triggers, a view and starting rows. Runs after baseline/schema.sql.

-- Checks (0042, 0068, 0070, 0071)
ALTER TABLE "checkout_promotion" ADD CONSTRAINT "checkoutPromotion_amounts_check"
  CHECK ("value" >= 0 AND "minimum_subtotal" >= 0 AND ("maximum_discount" IS NULL OR "maximum_discount" >= 0));
ALTER TABLE "checkout_promotion" ADD CONSTRAINT "checkoutPromotion_usage_check"
  CHECK ("used_count" >= 0 AND ("usage_limit" IS NULL OR "usage_limit" >= 0));
ALTER TABLE "payment_allocation" ADD CONSTRAINT "paymentAllocation_amount_check"
  CHECK ("amount" > 0);
ALTER TABLE "checkout_promotion_redemption" ADD CONSTRAINT "checkoutPromotionRedemption_amount_check"
  CHECK ("discount_amount" >= 0);
ALTER TABLE "checkout_setting" ADD CONSTRAINT "checkoutSetting_shippingFee_check"
  CHECK ("default_shipping_fee" >= 0);
ALTER TABLE "checkout_setting" ADD CONSTRAINT "checkoutSetting_taxPercentage_check"
  CHECK ("tax_percentage" >= 0 AND "tax_percentage" <= 100);
ALTER TABLE "checkout_setting" ADD CONSTRAINT "checkoutSetting_creditDays_check"
  CHECK ("wholesale_credit_days" >= 0);
ALTER TABLE "checkout_setting" ADD CONSTRAINT "checkoutSetting_deliveryMode_check"
  CHECK ("allow_self_pickup" OR "allow_courier");
ALTER TABLE "purchase_event" ADD CONSTRAINT "purchaseEvent_source_check"
  CHECK (("source_type" = 'platform_order' AND "order_id" IS NOT NULL AND "purchase_id" IS NULL) OR ("source_type" = 'manual_purchase' AND "purchase_id" IS NOT NULL AND "order_id" IS NULL));
ALTER TABLE "inventory_movement" ADD CONSTRAINT "inventoryMovement_quantity_check"
  CHECK ("quantity" > 0);
ALTER TABLE "inventory_movement" ADD CONSTRAINT "inventoryMovement_cost_check"
  CHECK (("unit_cost" IS NULL OR "unit_cost" >= 0) AND ("total_cost" IS NULL OR "total_cost" >= 0));
ALTER TABLE "product_variant" ADD CONSTRAINT "product_variant_exchange_credit_nonnegative"
  CHECK ("exchange_credit_amount" >= 0);
ALTER TABLE "order_item" ADD CONSTRAINT "order_item_empty_pack_quantities_valid"
  CHECK ("expected_empty_pack_qty" >= 0 AND "collected_empty_pack_qty" >= 0 AND "converted_to_new_qty" >= 0 AND "collected_empty_pack_qty" + "converted_to_new_qty" <= "expected_empty_pack_qty");
ALTER TABLE "payment" ADD CONSTRAINT "payment_single_purchase_source_check"
  CHECK ((("order_id" IS NOT NULL)::integer + ("purchase_id" IS NOT NULL)::integer) = 1);

-- Indexes (0037, 0093)
CREATE INDEX IF NOT EXISTS "product_variant_catalog_variant_idx" ON "product_variant" ("catalog_variant_id");
CREATE UNIQUE INDEX IF NOT EXISTS "product_variant_product_catalog_active_unique"
  ON "product_variant" ("product_id", "catalog_variant_id")
  WHERE "is_active" = true AND "catalog_variant_id" IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "brand_global_slug_unique" ON "brand" ("slug") WHERE "owner_id" IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "brand_owner_slug_unique" ON "brand" ("owner_id", "slug") WHERE "owner_id" IS NOT NULL;
CREATE INDEX IF NOT EXISTS "brand_owner_idx" ON "brand" ("owner_type", "owner_id");
CREATE UNIQUE INDEX IF NOT EXISTS "variant_option_scope_signature_unique"
  ON "variant_option" (COALESCE("owner_id", ''), COALESCE("type_id", 0), COALESCE("category_id", 0), "canonical_signature")
  WHERE "canonical_signature" IS NOT NULL;
CREATE INDEX IF NOT EXISTS "variant_option_owner_idx" ON "variant_option" ("owner_type", "owner_id");

-- Stock integrity view (0037)
CREATE OR REPLACE VIEW "shop_inventory_integrity_violations" AS
SELECT
    i."id" AS "inventory_id",
    i."owner_id",
    i."variant_id",
    pv."sku" AS "local_sku",
    p."creator_source",
    p."created_by_id",
    pv."catalog_variant_id"
FROM "inventory" i
JOIN "product_variant" pv ON pv."id" = i."variant_id"
JOIN "product" p ON p."id" = pv."product_id"
WHERE i."owner_type" = 'shop'
  AND (
    p."creator_source" <> 'shop'
    OR p."created_by_id" IS DISTINCT FROM i."owner_id"
  );

-- Stock and order guards (0038)
CREATE OR REPLACE FUNCTION assert_inventory_variant_owner()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  variant_creator product_creator_source;
  variant_owner text;
BEGIN
  SELECT
    p.creator_source,
    COALESCE(p.created_by_id, p.created_by_warehouse_id)
  INTO variant_creator, variant_owner
  FROM product_variant pv
  JOIN product p ON p.id = pv.product_id
  WHERE pv.id = NEW.variant_id;

  IF variant_creator IS NULL THEN
    RAISE EXCEPTION 'Inventory variant % has no product owner', NEW.variant_id;
  END IF;

  IF NEW.owner_type = 'shop'
     AND (variant_creator <> 'shop' OR variant_owner IS DISTINCT FROM NEW.owner_id) THEN
    RAISE EXCEPTION
      'Shop inventory owner % cannot reference % variant % owned by %',
      NEW.owner_id, variant_creator, NEW.variant_id, variant_owner;
  END IF;

  IF NEW.owner_type = 'warehouse'
     AND (variant_creator <> 'warehouse' OR variant_owner IS DISTINCT FROM NEW.owner_id) THEN
    RAISE EXCEPTION
      'Warehouse inventory owner % cannot reference % variant % owned by %',
      NEW.owner_id, variant_creator, NEW.variant_id, variant_owner;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS inventory_variant_owner_guard ON inventory;
CREATE TRIGGER inventory_variant_owner_guard
BEFORE INSERT OR UPDATE OF owner_type, owner_id, variant_id
ON inventory
FOR EACH ROW
EXECUTE FUNCTION assert_inventory_variant_owner();

CREATE OR REPLACE FUNCTION assert_b2b_order_item_catalog_identity()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  current_order_type b2b_order_type;
  source_option_id integer;
  source_catalog_id integer;
  target_catalog_id integer;
  allowed_conversion_target_id integer;
BEGIN
  SELECT o.order_type INTO current_order_type
  FROM "order" o
  WHERE o.id = NEW.order_id;

  IF current_order_type IS DISTINCT FROM 'b2b' OR NEW.variant_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT pv.source_variant_option_id, pv.catalog_variant_id
  INTO source_option_id, source_catalog_id
  FROM product_variant pv
  WHERE pv.id = NEW.variant_id;

  -- Legacy unstructured lines remain compatible. Every structured B2B line
  -- created after this migration must carry the canonical source identity.
  IF source_option_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF source_catalog_id IS NULL
     OR NEW.catalog_variant_id IS NULL
     OR NEW.catalog_variant_id IS DISTINCT FROM source_catalog_id THEN
    RAISE EXCEPTION
      'Structured B2B order item must match source catalog variant (source %, supplied %)',
      source_catalog_id, NEW.catalog_variant_id;
  END IF;

  IF NEW.target_variant_id IS NOT NULL THEN
    SELECT pv.catalog_variant_id INTO target_catalog_id
    FROM product_variant pv
    WHERE pv.id = NEW.target_variant_id;

    SELECT cv.conversion_target_catalog_variant_id
    INTO allowed_conversion_target_id
    FROM catalog_variant cv
    WHERE cv.id = source_catalog_id;

    IF target_catalog_id IS NULL OR (
      target_catalog_id IS DISTINCT FROM source_catalog_id
      AND target_catalog_id IS DISTINCT FROM allowed_conversion_target_id
    ) THEN
      RAISE EXCEPTION
        'B2B target catalog variant % is incompatible with source %',
        target_catalog_id, source_catalog_id;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS b2b_order_item_catalog_identity_guard ON order_item;
CREATE TRIGGER b2b_order_item_catalog_identity_guard
BEFORE INSERT OR UPDATE OF order_id, variant_id, target_variant_id, catalog_variant_id
ON order_item
FOR EACH ROW
EXECUTE FUNCTION assert_b2b_order_item_catalog_identity();

-- Variant attributes the Create Product form offers (0095)
INSERT INTO "variant_attribute" ("name", "options", "sort_order") VALUES
('Type', '["New","Exchange","Refill","Regular","Premium","Standard"]'::jsonb, 0),
  ('Size', '["XS","S","M","L","XL","XXL","XXXL","28","30","32","34","36","38","39","40","41","42","43","44","12 KG","16 KG","30 KG","33 KG"]'::jsonb, 1),
  ('Weight', '["50g","100g","250g","500g","750g","1KG","2KG","5KG","10KG","15KG","20KG","25KG","30KG","50KG"]'::jsonb, 2),
  ('Pack', '["1 Pack","2 Pack","24 Pack","Single Pack","Family Pack","Combo Pack"]'::jsonb, 3),
  ('Brand', '["ACI","PRAN","Unilever","Bashundhara","Omera","Jamuna","Fresh","RFL","Walton","Samsung","Apple","Local Brand"]'::jsonb, 4),
  ('Colour', '["Black","White","Red","Blue","Green","Yellow","Brown","Grey","Pink","Purple","Orange","Navy Blue","Silver","Golden"]'::jsonb, 5),
  ('Model', '["Custom Model"]'::jsonb, 6),
  ('Storage', '["4/64GB","4/128GB","6/128GB","8/128GB","8/256GB","12/256GB","12/512GB","16/512GB","1TB"]'::jsonb, 7),
  ('Capacity', '["1L","2L","5L","10L","20L"]'::jsonb, 8),
  ('Quality', '["Premium","Standard","Regular","Grade A","Grade B","Grade C","Organic","Imported","Local"]'::jsonb, 9),
  ('Grade', '["Grade A","Grade B","Grade C"]'::jsonb, 10)
ON CONFLICT ("name") DO NOTHING;
