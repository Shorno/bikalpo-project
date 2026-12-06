ALTER TABLE "order" ADD COLUMN IF NOT EXISTS "buyer_proofs" jsonb DEFAULT '[]'::jsonb NOT NULL;
