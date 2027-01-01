CREATE TABLE "saved_item" (
	"id" serial PRIMARY KEY NOT NULL,
	"consumer_id" text NOT NULL,
	"product_id" integer NOT NULL,
	"variant_id" integer,
	"shop_id" text,
	"quantity" integer DEFAULT 1 NOT NULL,
	"cylinder_sale_mode" "cylinder_sale_mode" DEFAULT 'new' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "saved_item" ADD CONSTRAINT "saved_item_consumer_id_user_id_fk" FOREIGN KEY ("consumer_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_item" ADD CONSTRAINT "saved_item_product_id_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."product"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_item" ADD CONSTRAINT "saved_item_variant_id_product_variant_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variant"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_item" ADD CONSTRAINT "saved_item_shop_id_user_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "savedItem_consumerId_idx" ON "saved_item" USING btree ("consumer_id");--> statement-breakpoint
CREATE INDEX "savedItem_productId_idx" ON "saved_item" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "savedItem_variantId_idx" ON "saved_item" USING btree ("variant_id");--> statement-breakpoint
CREATE INDEX "savedItem_shopId_idx" ON "saved_item" USING btree ("shop_id");