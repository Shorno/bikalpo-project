-- Daybook Close Day (client Daybook.pdf, 2026-12-22): counted cash per day.
CREATE TABLE IF NOT EXISTS "day_close" (
  "id" serial PRIMARY KEY NOT NULL,
  "owner_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "owner_type" "ledger_owner_type" NOT NULL,
  "business_date" date NOT NULL,
  "system_cash" numeric(14, 2) NOT NULL,
  "counted_cash" numeric(14, 2) NOT NULL,
  "difference" numeric(14, 2) NOT NULL,
  "closed_by_id" text REFERENCES "user"("id") ON DELETE SET NULL,
  "closed_at" timestamp DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "dayClose_owner_date_unique"
  ON "day_close" ("owner_id", "owner_type", "business_date");
