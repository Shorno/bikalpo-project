CREATE TABLE "buyer_notification" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"type" text NOT NULL,
	"order_id" integer NOT NULL,
	"shop_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"read_at" timestamp
);
--> statement-breakpoint
ALTER TABLE "buyer_notification" ADD CONSTRAINT "buyer_notification_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "buyer_notification" ADD CONSTRAINT "buyer_notification_order_id_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."order"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "buyer_notification" ADD CONSTRAINT "buyer_notification_shop_id_user_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "buyerNotification_user_idx" ON "buyer_notification" USING btree ("user_id","id");--> statement-breakpoint
CREATE INDEX "buyerNotification_order_idx" ON "buyer_notification" USING btree ("order_id");--> statement-breakpoint
-- What a consumer is told about an order. Written here, not in the code that
-- changes orders, so no place can forget it (about 60 places do).
CREATE OR REPLACE FUNCTION notify_buyer_of_order()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  kind text;
BEGIN
  IF NEW.order_type <> 'b2c' THEN
    RETURN NULL;
  END IF;

  IF TG_OP = 'INSERT' THEN
    -- A sale made at the shop's counter is saved as done already.
    kind := CASE
      WHEN NEW.is_open_order AND NEW.status = 'matching_shop' THEN 'open_order_sent'
      WHEN NEW.status = 'pending' THEN 'order_placed'
    END;
  ELSE
    kind := CASE
      WHEN NEW.status = 'cancelled' THEN CASE
        WHEN NEW.open_order_outcome = 'no_offers' THEN 'no_offers'
        WHEN NEW.open_order_outcome = 'selection_expired' THEN 'offers_expired'
        WHEN NEW.cancel_kind = 'rejected' THEN 'order_rejected'
        ELSE 'order_cancelled'
      END
      WHEN NEW.status = 'delivered' THEN 'order_delivered'
      WHEN NEW.status = 'returned' THEN 'order_returned'
      WHEN NEW.status = 'processing'
        AND NEW.shipped_at IS DISTINCT FROM OLD.shipped_at THEN 'out_for_delivery'
      WHEN OLD.status IN ('pending', 'matching_shop', 'negotiating')
        AND NEW.status IN ('approved', 'confirmed', 'ready_for_dispatch', 'partially_invoiced', 'invoiced')
        THEN CASE
          WHEN NEW.modified_by_warehouse_at IS NOT NULL THEN 'order_changed'
          ELSE 'order_accepted'
        END
    END;
    -- Cancelling an invoiced order passes through "returned" first.
    IF kind = 'order_cancelled' THEN
      DELETE FROM buyer_notification
      WHERE order_id = NEW.id AND type = 'order_returned' AND created_at = now();
    END IF;
  END IF;

  IF kind IS NOT NULL THEN
    INSERT INTO buyer_notification (user_id, type, order_id, shop_id)
    VALUES (NEW.user_id, kind, NEW.id, NEW.shop_id);
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER buyer_notification_order_placed
AFTER INSERT ON "order"
FOR EACH ROW
EXECUTE FUNCTION notify_buyer_of_order();
--> statement-breakpoint
CREATE TRIGGER buyer_notification_order_moved
AFTER UPDATE OF status ON "order"
FOR EACH ROW
WHEN (OLD.status IS DISTINCT FROM NEW.status)
EXECUTE FUNCTION notify_buyer_of_order();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION notify_buyer_of_offer()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO buyer_notification (user_id, type, order_id, shop_id)
  SELECT o.user_id, 'offer_received', o.id, NEW.shop_id
  FROM "order" o
  WHERE o.id = NEW.sub_order_id;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER buyer_notification_offer
AFTER UPDATE OF status ON open_order_bid
FOR EACH ROW
WHEN (NEW.status = 'submitted' AND OLD.status IS DISTINCT FROM NEW.status)
EXECUTE FUNCTION notify_buyer_of_offer();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION notify_buyer_of_pickup()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO buyer_notification (user_id, type, order_id, shop_id)
  SELECT o.user_id, 'ready_for_pickup', o.id, o.shop_id
  FROM "order" o
  WHERE o.id = NEW.order_id AND o.order_type = 'b2c';
  RETURN NULL;
END;
$$;
--> statement-breakpoint
-- The pickup code is what makes an order ready to collect.
CREATE TRIGGER buyer_notification_pickup
AFTER UPDATE OF completion_otp ON invoice
FOR EACH ROW
WHEN (
  NEW.fulfillment_mode = 'self_pickup'
  AND OLD.completion_otp IS NULL
  AND NEW.completion_otp IS NOT NULL
)
EXECUTE FUNCTION notify_buyer_of_pickup();
--> statement-breakpoint
-- Tells the API that this user's bell changed. Sent when the change is saved.
CREATE OR REPLACE FUNCTION publish_buyer_notification()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM pg_notify('buyer_notification', NEW.user_id);
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER buyer_notification_publish
AFTER INSERT OR UPDATE OF read_at ON buyer_notification
FOR EACH ROW
EXECUTE FUNCTION publish_buyer_notification();
