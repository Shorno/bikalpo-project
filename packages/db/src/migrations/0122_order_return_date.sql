-- Return date on a buyer's Create Return form (client return.pdf, 2026-12-21).
ALTER TABLE "order_return" ADD COLUMN IF NOT EXISTS "return_date" date;
