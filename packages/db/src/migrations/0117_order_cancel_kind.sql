-- Who cancelled a B2B order and at what stage (client rules 2026-12-20):
-- 'cancelled' = buyer before Accept, 'cancel_order' = after Accept or after
-- invoice, 'rejected' = the seller rejected it. NULL on older rows. Additive.
ALTER TABLE "order" ADD COLUMN IF NOT EXISTS "cancel_kind" varchar(20);
