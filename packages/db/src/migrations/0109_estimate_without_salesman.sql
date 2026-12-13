-- Sellers can make estimates themselves, with no salesman (client review 2026-12-12, Phase 9).
ALTER TABLE "estimate" ALTER COLUMN "salesman_id" DROP NOT NULL;
ALTER TABLE "estimate" ADD COLUMN IF NOT EXISTS "created_by" text REFERENCES "user"("id") ON DELETE SET NULL;
UPDATE "estimate" SET "created_by" = "salesman_id" WHERE "created_by" IS NULL AND "salesman_id" IS NOT NULL;
