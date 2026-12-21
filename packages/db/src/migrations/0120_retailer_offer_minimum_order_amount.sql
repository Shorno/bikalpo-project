-- An offer's minimum order (client 2026-12-20, item 17): the cart's total
-- must reach it before the offer applies, e.g. order ৳10,000 or more and
-- get ৳100 off. 0 = no minimum.
ALTER TABLE "retailer_offer" ADD COLUMN IF NOT EXISTS "minimum_order_amount" numeric(12, 2) DEFAULT '0' NOT NULL;
