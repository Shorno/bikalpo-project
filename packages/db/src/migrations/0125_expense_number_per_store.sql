ALTER TABLE "expense" DROP CONSTRAINT "expense_expense_number_unique";--> statement-breakpoint
ALTER TABLE "expense" ADD CONSTRAINT "expense_owner_number_unique" UNIQUE("owner_id","expense_number");