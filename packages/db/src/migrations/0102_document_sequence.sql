-- Document IDs (client's ID formats, 2026-12-04): daily serials such as the
-- 125 in ORD-261202-00125. One row per prefix and day, bumped atomically.
-- Additive only.
CREATE TABLE IF NOT EXISTS "document_sequence" (
	"key" varchar(40) PRIMARY KEY NOT NULL,
	"value" integer DEFAULT 0 NOT NULL
);
