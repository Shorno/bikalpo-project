-- POS payment methods are Cash, Bank and Online Payment (client 2026-12-20).
-- Adds "online"; bkash/nagad stay so older sales keep their value. Additive only.
ALTER TYPE "warehouse_pos_payment_method" ADD VALUE IF NOT EXISTS 'online';
