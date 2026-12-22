-- A buyer may have several Open Order requests live at once (user, 2026-12-23).
DROP INDEX IF EXISTS "order_one_active_open_request_per_user_idx";
