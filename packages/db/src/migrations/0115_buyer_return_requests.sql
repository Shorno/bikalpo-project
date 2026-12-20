-- Buyer-created return requests (client 2026-12-20). Additive only.
ALTER TYPE "return_status" ADD VALUE IF NOT EXISTS 'draft';
ALTER TYPE "return_status" ADD VALUE IF NOT EXISTS 'collected';

CREATE TYPE "return_settlement" AS ENUM ('refund', 'adjust');

ALTER TABLE "order_return" ADD COLUMN IF NOT EXISTS "return_ref" text;
ALTER TABLE "order_return" ADD COLUMN IF NOT EXISTS "settlement" "return_settlement";
ALTER TABLE "order_return" ADD COLUMN IF NOT EXISTS "settlement_amount" numeric(10, 2);
ALTER TABLE "order_return" ADD COLUMN IF NOT EXISTS "collected_at" timestamp;
ALTER TABLE "order_return" ADD COLUMN IF NOT EXISTS "collected_by" text REFERENCES "user"("id") ON DELETE SET NULL;
ALTER TABLE "order_return" ADD COLUMN IF NOT EXISTS "requested_by_buyer" boolean DEFAULT false NOT NULL;

CREATE INDEX IF NOT EXISTS "orderReturn_requestedByBuyer_idx" ON "order_return" ("requested_by_buyer");