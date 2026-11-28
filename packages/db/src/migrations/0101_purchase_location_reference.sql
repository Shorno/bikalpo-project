-- Add Stock / Manual Purchase (client, 2026-11-28): a typed warehouse
-- location or reference ("Rack B, shelf 3") for the whole entry, for every
-- seller. Additive and nullable only.
ALTER TABLE "purchase" ADD COLUMN IF NOT EXISTS "location_reference" varchar(200);
