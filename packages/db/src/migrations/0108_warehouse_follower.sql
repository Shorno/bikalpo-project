-- Retailers and wholesalers following a wholesaler (client review 2026-12-12).
-- Additive: a new table only.
CREATE TABLE IF NOT EXISTS "warehouse_follower" (
	"follower_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
	"follower_type" varchar(20) NOT NULL,
	"warehouse_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "warehouse_follower_pk" PRIMARY KEY ("follower_id", "warehouse_id"),
	CONSTRAINT "warehouse_follower_not_self" CHECK ("follower_id" <> "warehouse_id")
);
CREATE INDEX IF NOT EXISTS "warehouseFollower_warehouseId_idx" ON "warehouse_follower" ("warehouse_id");
