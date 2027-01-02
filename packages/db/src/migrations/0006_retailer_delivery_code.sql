-- A retailer's delivery is finished with the customer's code (client
-- 2027-01-02). Invoices still on their way get one; a delivery man who has
-- already left keeps the code his customer has.
UPDATE "invoice" i
SET "completion_otp" = COALESCE(
      (SELECT g."delivery_otp" FROM "delivery_group_invoice" g
       WHERE g."invoice_id" = i."id" AND g."status" = 'pending'
       ORDER BY g."id" DESC LIMIT 1),
      (1000 + floor(random() * 9000))::int::text
    ),
    "completion_otp_generated_at" = now()
FROM "order" o
WHERE o."id" = i."order_id"
  AND o."order_type" = 'b2c'
  AND o."shop_id" IS NOT NULL
  AND i."fulfillment_mode" = 'internal_delivery'
  AND i."completion_otp" IS NULL
  AND i."delivery_status" NOT IN ('delivered', 'returned');
