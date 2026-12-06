ALTER TABLE "order" ADD COLUMN IF NOT EXISTS "other_charge" numeric(10, 2) DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE "order" ADD COLUMN IF NOT EXISTS "charge_rates" jsonb;--> statement-breakpoint
ALTER TABLE "invoice" ADD COLUMN IF NOT EXISTS "other_charge" numeric(10, 2) DEFAULT '0' NOT NULL;
