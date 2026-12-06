-- A wholesaler's approval with changed quantities updated the order total but
-- left due_amount at the pre-edit total (fixed in the warehouse router). Bring
-- those orders' due back to total minus paid. Only rows where the due is above
-- total - paid are touched, which this bug alone produces.
UPDATE "order"
SET "due_amount" = GREATEST(0, "total" - "paid_amount")
WHERE "modified_by_warehouse_at" IS NOT NULL
	AND "status" NOT IN ('cancelled', 'returned')
	AND "due_amount" > GREATEST(0, "total" - "paid_amount");
