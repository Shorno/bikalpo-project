-- The whole database as of 2026-12-24. It replaces migrations 0000 to 0126, which
-- could not run on an empty database. Later migrations build on this one.

-- The app saves and reads every time as UTC. PostgreSQL takes the time zone of the
-- PC it is installed on, which would put new rows hours ahead.
DO $$ BEGIN EXECUTE format('ALTER DATABASE %I SET timezone TO %L', current_database(), 'UTC'); END $$;
--> statement-breakpoint

-- Used by column defaults and document numbers, so they come before the tables.
CREATE SEQUENCE "public"."stock_receipt_number_seq";
--> statement-breakpoint
CREATE SEQUENCE "public"."catalog_variant_global_sku_seq";
--> statement-breakpoint
CREATE SEQUENCE "public"."retailer_pos_invoice_seq";
--> statement-breakpoint
CREATE SEQUENCE "public"."warehouse_damage_entry_no_seq";
--> statement-breakpoint
CREATE SEQUENCE "public"."warehouse_pos_invoice_seq";
--> statement-breakpoint

-- Tables, generated from src/schema by drizzle-kit.
CREATE TYPE "public"."cart_mode" AS ENUM('open_order', 'direct');--> statement-breakpoint
CREATE TYPE "public"."cylinder_sale_mode" AS ENUM('new', 'exchange');--> statement-breakpoint
CREATE TYPE "public"."carton_status" AS ENUM('active', 'reserved', 'broken', 'dispatched', 'sold', 'damaged');--> statement-breakpoint
CREATE TYPE "public"."catalog_approval_request_type" AS ENUM('brand', 'variant_option', 'core_product');--> statement-breakpoint
CREATE TYPE "public"."catalog_approval_status" AS ENUM('pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."checkout_promotion_audience" AS ENUM('retail', 'wholesale', 'all');--> statement-breakpoint
CREATE TYPE "public"."checkout_promotion_type" AS ENUM('fixed', 'percentage');--> statement-breakpoint
CREATE TYPE "public"."complaint_priority" AS ENUM('medium', 'high', 'critical');--> statement-breakpoint
CREATE TYPE "public"."complaint_status" AS ENUM('open', 'investigating', 'resolved', 'closed');--> statement-breakpoint
CREATE TYPE "public"."complaint_type" AS ENUM('delivery', 'payment', 'product');--> statement-breakpoint
CREATE TYPE "public"."brand_creation_mode" AS ENUM('batch', 'single');--> statement-breakpoint
CREATE TYPE "public"."catalog_creator_source" AS ENUM('admin', 'warehouse', 'shop');--> statement-breakpoint
CREATE TYPE "public"."damage_status" AS ENUM('active', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."damage_type" AS ENUM('physical', 'expired', 'lost');--> statement-breakpoint
CREATE TYPE "public"."delivery_area_status" AS ENUM('active', 'inactive');--> statement-breakpoint
CREATE TYPE "public"."delivery_group_status" AS ENUM('pending_assignment', 'assigned', 'out_for_delivery', 'completed', 'partial');--> statement-breakpoint
CREATE TYPE "public"."delivery_invoice_status" AS ENUM('pending', 'delivered', 'failed', 'returned');--> statement-breakpoint
CREATE TYPE "public"."payment_collection_method" AS ENUM('cash', 'bkash', 'nagad', 'bank_transfer', 'other');--> statement-breakpoint
CREATE TYPE "public"."supervisor_approval" AS ENUM('pending', 'approved', 'flagged');--> statement-breakpoint
CREATE TYPE "public"."empty_pack_movement_type" AS ENUM('exchange_in', 'damage', 'supplier_return', 'sale_application');--> statement-breakpoint
CREATE TYPE "public"."empty_pack_status" AS ENUM('collected', 'submitted', 'verified', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."estimate_discount_type" AS ENUM('percent', 'amount');--> statement-breakpoint
CREATE TYPE "public"."estimate_status" AS ENUM('draft', 'pending', 'sent', 'approved', 'rejected', 'converted');--> statement-breakpoint
CREATE TYPE "public"."expense_payment_method" AS ENUM('cash', 'bank', 'mobile_banking');--> statement-breakpoint
CREATE TYPE "public"."owner_type" AS ENUM('warehouse', 'shop', 'restaurant');--> statement-breakpoint
CREATE TYPE "public"."balance_sheet_line" AS ENUM('cash_and_bank', 'accounts_receivable', 'inventory', 'other_current_assets', 'fixed_assets', 'supplier_advance', 'supplier_refund_receivable', 'accounts_payable', 'customer_advance', 'loan_payable', 'owner_capital', 'current_year_profit', 'owner_drawings');--> statement-breakpoint
CREATE TYPE "public"."profit_and_loss_line" AS ENUM('product_sales', 'service_income', 'other_income', 'total_income', 'product_purchase_cost', 'gross_profit', 'operating_expenses', 'net_profit');--> statement-breakpoint
CREATE TYPE "public"."finance_account_type" AS ENUM('asset', 'liability', 'equity', 'income', 'cogs', 'expense');--> statement-breakpoint
CREATE TYPE "public"."finance_normal_balance" AS ENUM('debit', 'credit');--> statement-breakpoint
CREATE TYPE "public"."finance_owner_type" AS ENUM('warehouse', 'shop', 'restaurant');--> statement-breakpoint
CREATE TYPE "public"."finance_payment_account_type" AS ENUM('cash', 'bank', 'mobile_banking');--> statement-breakpoint
CREATE TYPE "public"."financial_ledger_direction" AS ENUM('debit', 'credit');--> statement-breakpoint
CREATE TYPE "public"."financial_ledger_entry_type" AS ENUM('expense', 'purchase_cash', 'purchase_credit', 'supplier_payment', 'sale', 'adjustment');--> statement-breakpoint
CREATE TYPE "public"."financial_ledger_ref_type" AS ENUM('expense', 'purchase', 'supplier_payment', 'order', 'adjustment');--> statement-breakpoint
CREATE TYPE "public"."ledger_owner_type" AS ENUM('warehouse', 'shop', 'restaurant');--> statement-breakpoint
CREATE TYPE "public"."inventory_owner_type" AS ENUM('super_seller', 'shop', 'warehouse');--> statement-breakpoint
CREATE TYPE "public"."inventory_movement_direction" AS ENUM('in', 'out');--> statement-breakpoint
CREATE TYPE "public"."inventory_movement_reason" AS ENUM('purchase_receipt', 'purchase_return', 'purchase_reversal', 'sale_fulfillment', 'sale_return', 'manual_adjustment');--> statement-breakpoint
CREATE TYPE "public"."invoice_delivery_status" AS ENUM('not_assigned', 'pending', 'out_for_delivery', 'delivered', 'failed', 'returned');--> statement-breakpoint
CREATE TYPE "public"."invoice_fulfillment_mode" AS ENUM('self_pickup', 'delivery', 'internal_delivery', 'third_party');--> statement-breakpoint
CREATE TYPE "public"."invoice_payment_status" AS ENUM('unpaid', 'collected', 'settled');--> statement-breakpoint
CREATE TYPE "public"."invoice_type" AS ENUM('main', 'split');--> statement-breakpoint
CREATE TYPE "public"."invoice_vehicle_type" AS ENUM('bike', 'car', 'van', 'truck');--> statement-breakpoint
CREATE TYPE "public"."item_request_status" AS ENUM('pending', 'approved', 'rejected', 'suggested');--> statement-breakpoint
CREATE TYPE "public"."journal_entry_status" AS ENUM('draft', 'posted', 'voided');--> statement-breakpoint
CREATE TYPE "public"."journal_source_type" AS ENUM('manual', 'expense', 'purchase', 'order', 'supplier_payment', 'payment', 'purchase_event', 'purchase_return', 'customer_advance', 'supplier_advance', 'opening_stock', 'owner_capital', 'loan', 'adjustment');--> statement-breakpoint
CREATE TYPE "public"."journal_transaction_type" AS ENUM('opening_stock', 'owner_capital_invested', 'fixed_asset_purchase', 'loan_received', 'product_purchase_cash', 'product_purchase_due', 'supplier_advance_payment', 'purchase_receipt', 'supplier_advance_applied', 'supplier_advance_refunded', 'supplier_payment', 'purchase_return_due', 'purchase_return_paid', 'supplier_refund_received', 'product_sale_cash', 'product_sale_due', 'customer_advance_payment', 'customer_payment', 'sale_return', 'operating_expense', 'owner_drawing');--> statement-breakpoint
CREATE TYPE "public"."open_order_bid_status" AS ENUM('available', 'locked', 'submitted', 'expired', 'released', 'lost');--> statement-breakpoint
CREATE TYPE "public"."open_order_discount_type" AS ENUM('fixed', 'percentage');--> statement-breakpoint
CREATE TYPE "public"."open_order_reservation_state" AS ENUM('none', 'held', 'released', 'consumed');--> statement-breakpoint
CREATE TYPE "public"."b2b_order_type" AS ENUM('b2b', 'b2c');--> statement-breakpoint
CREATE TYPE "public"."open_order_outcome" AS ENUM('consumer_cancelled', 'no_offers', 'selection_expired');--> statement-breakpoint
CREATE TYPE "public"."order_delivery_mode" AS ENUM('self_pickup', 'courier');--> statement-breakpoint
CREATE TYPE "public"."order_payment_plan" AS ENUM('pay_now', 'partial', 'pay_later');--> statement-breakpoint
CREATE TYPE "public"."order_source" AS ENUM('direct', 'salesman', 'estimate', 'pre_order');--> statement-breakpoint
CREATE TYPE "public"."order_status" AS ENUM('pending', 'approved', 'ready_for_dispatch', 'partially_invoiced', 'invoiced', 'matching_shop', 'negotiating', 'confirmed', 'processing', 'delivered', 'returned', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."payment_method" AS ENUM('cash_on_delivery', 'bkash', 'nagad', 'bank_transfer', 'card');--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('pending', 'partial', 'paid', 'failed', 'partially_refunded', 'refunded');--> statement-breakpoint
CREATE TYPE "public"."refund_type" AS ENUM('cash', 'wallet', 'adjustment');--> statement-breakpoint
CREATE TYPE "public"."return_settlement" AS ENUM('refund', 'adjust');--> statement-breakpoint
CREATE TYPE "public"."return_status" AS ENUM('draft', 'pending', 'approved', 'rejected', 'processed', 'collected');--> statement-breakpoint
CREATE TYPE "public"."return_type" AS ENUM('full', 'partial');--> statement-breakpoint
CREATE TYPE "public"."payment_entry_type" AS ENUM('payment', 'refund');--> statement-breakpoint
CREATE TYPE "public"."payment_transaction_status" AS ENUM('pending', 'processing', 'completed', 'failed', 'refund_pending', 'refunded', 'partially_refunded', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."purchase_payment_purpose" AS ENUM('order_payment', 'supplier_advance', 'payable_settlement');--> statement-breakpoint
CREATE TYPE "public"."purchase_payment_timing" AS ENUM('before_receipt', 'at_receipt', 'after_receipt');--> statement-breakpoint
CREATE TYPE "public"."product_creator_source" AS ENUM('admin', 'warehouse', 'shop', 'unknown');--> statement-breakpoint
CREATE TYPE "public"."product_status" AS ENUM('active', 'inactive', 'draft');--> statement-breakpoint
CREATE TYPE "public"."tracking_type" AS ENUM('none', 'batch', 'serial');--> statement-breakpoint
CREATE TYPE "public"."product_visibility" AS ENUM('public', 'private', 'unlisted');--> statement-breakpoint
CREATE TYPE "public"."product_request_status" AS ENUM('pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."inventory_behaviour" AS ENUM('auto_break', 'loose_convert', 'fixed_pack');--> statement-breakpoint
CREATE TYPE "public"."product_type_family" AS ENUM('grocery', 'fashion', 'footwear', 'electronics', 'lpg', 'bulk_liquid', 'generic');--> statement-breakpoint
CREATE TYPE "public"."variant_order_type" AS ENUM('b2b', 'b2c');--> statement-breakpoint
CREATE TYPE "public"."pack_type" AS ENUM('sack', 'carton', 'packet', 'loose', 'bottle', 'can', 'jar', 'pouch', 'box', 'unit', 'pair', 'cylinder', 'drum', 'bundle');--> statement-breakpoint
CREATE TYPE "public"."variant_type" AS ENUM('trade', 'retail');--> statement-breakpoint
CREATE TYPE "public"."visibility_role" AS ENUM('shop_owner', 'consumer', 'all');--> statement-breakpoint
CREATE TYPE "public"."purchase_entry_mode" AS ENUM('new', 'exchange');--> statement-breakpoint
CREATE TYPE "public"."purchase_payment_status" AS ENUM('unpaid', 'partial', 'paid', 'refund_pending', 'partially_refunded', 'refunded');--> statement-breakpoint
CREATE TYPE "public"."purchase_payment_type" AS ENUM('cash', 'credit');--> statement-breakpoint
CREATE TYPE "public"."purchase_status" AS ENUM('draft', 'received', 'partial', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."purchase_verification_status" AS ENUM('pending', 'verified', 'on_hold');--> statement-breakpoint
CREATE TYPE "public"."purchase_event_category" AS ENUM('purchase', 'payment', 'inventory', 'accounting', 'communication');--> statement-breakpoint
CREATE TYPE "public"."purchase_event_source" AS ENUM('platform_order', 'manual_purchase');--> statement-breakpoint
CREATE TYPE "public"."purchase_event_type" AS ENUM('draft_created', 'verification_passed', 'verification_on_hold', 'checkout_confirmed', 'submitted', 'otp_verified', 'accepted', 'payment_initiated', 'payment_completed', 'payment_failed', 'advance_recorded', 'partially_received', 'received', 'inventory_recognized', 'payable_created', 'advance_applied', 'payment_settled', 'cancelled', 'refund_requested', 'refund_verified', 'refund_approved', 'refund_processed', 'refund_completed', 'return_processed', 'accounting_posted', 'communication_recorded');--> statement-breakpoint
CREATE TYPE "public"."shop_warehouse_status" AS ENUM('active', 'pending', 'disconnected');--> statement-breakpoint
CREATE TYPE "public"."adjustment_reason" AS ENUM('physical_count', 'damage', 'expired', 'theft', 'system_error', 'other');--> statement-breakpoint
CREATE TYPE "public"."adjustment_status" AS ENUM('draft', 'submitted', 'approved', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."adjustment_type" AS ENUM('increase', 'decrease', 'damage', 'loss', 'correction');--> statement-breakpoint
CREATE TYPE "public"."stock_entry_cost_type" AS ENUM('per_kg', 'per_pack', 'per_carton', 'per_unit');--> statement-breakpoint
CREATE TYPE "public"."stock_entry_type" AS ENUM('loose', 'pack', 'carton', 'direct');--> statement-breakpoint
CREATE TYPE "public"."stock_receipt_payment_method" AS ENUM('cash', 'bank');--> statement-breakpoint
CREATE TYPE "public"."supplier_status" AS ENUM('active', 'suspended');--> statement-breakpoint
CREATE TYPE "public"."ticket_category" AS ENUM('order', 'payment', 'delivery', 'account', 'other');--> statement-breakpoint
CREATE TYPE "public"."ticket_priority" AS ENUM('low', 'medium', 'high', 'critical');--> statement-breakpoint
CREATE TYPE "public"."ticket_status" AS ENUM('open', 'in_progress', 'resolved', 'closed');--> statement-breakpoint
CREATE TYPE "public"."tolet_booking_request_status" AS ENUM('pending', 'accepted', 'rejected', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."tolet_preferred_tenant" AS ENUM('family', 'bachelor', 'office', 'female', 'any');--> statement-breakpoint
CREATE TYPE "public"."tolet_property_status" AS ENUM('active', 'inactive', 'blocked');--> statement-breakpoint
CREATE TYPE "public"."tolet_unit_listing_status" AS ENUM('draft', 'active', 'paused', 'closed');--> statement-breakpoint
CREATE TYPE "public"."tolet_unit_listing_visibility" AS ENUM('public', 'qr_only');--> statement-breakpoint
CREATE TYPE "public"."tolet_unit_status" AS ENUM('vacant', 'booked', 'occupied', 'inactive');--> statement-breakpoint
CREATE TYPE "public"."tolet_rent_payment_status" AS ENUM('pending', 'paid');--> statement-breakpoint
CREATE TYPE "public"."tolet_rental_alert_status" AS ENUM('active', 'paused', 'fulfilled');--> statement-breakpoint
CREATE TYPE "public"."tolet_rental_contract_status" AS ENUM('active', 'leaving', 'completed');--> statement-breakpoint
CREATE TYPE "public"."variant_option_type" AS ENUM('pack', 'loose');--> statement-breakpoint
CREATE TYPE "public"."warehouse_damage_mode" AS ENUM('loose', 'pack', 'carton', 'direct');--> statement-breakpoint
CREATE TYPE "public"."warehouse_damage_status" AS ENUM('draft', 'posted', 'reversed');--> statement-breakpoint
CREATE TYPE "public"."warehouse_damage_type" AS ENUM('physical', 'expired', 'lost');--> statement-breakpoint
CREATE TYPE "public"."warehouse_pos_cart_status" AS ENUM('held', 'converted', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."warehouse_pos_customer_type" AS ENUM('walk_in', 'retail', 'wholesale');--> statement-breakpoint
CREATE TYPE "public"."warehouse_pos_payment_entry_type" AS ENUM('payment', 'reversal');--> statement-breakpoint
CREATE TYPE "public"."warehouse_pos_payment_method" AS ENUM('cash', 'bkash', 'nagad', 'bank', 'due', 'online');--> statement-breakpoint
CREATE TYPE "public"."warehouse_pos_payment_status" AS ENUM('paid', 'partial', 'due');--> statement-breakpoint
CREATE TYPE "public"."warehouse_pos_sale_status" AS ENUM('completed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."warehouse_pos_sale_type" AS ENUM('retail', 'wholesale');--> statement-breakpoint
CREATE TYPE "public"."warehouse_warehouse_status" AS ENUM('active', 'pending', 'disconnected');--> statement-breakpoint
CREATE TABLE "address" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"label" text DEFAULT 'Home' NOT NULL,
	"recipient_name" text NOT NULL,
	"phone" text NOT NULL,
	"address" text NOT NULL,
	"city" text NOT NULL,
	"area" text,
	"postal_code" text,
	"lat" text,
	"lng" text,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "admin_invite" (
	"id" serial PRIMARY KEY NOT NULL,
	"invite_code" varchar(20) NOT NULL,
	"admin_user_id" text NOT NULL,
	"invite_method" varchar(30) DEFAULT 'direct_call' NOT NULL,
	"invited_phone" varchar(20) NOT NULL,
	"invited_name" varchar(255),
	"invited_user_id" text,
	"user_type" varchar(20) DEFAULT 'retailer' NOT NULL,
	"status" varchar(20) DEFAULT 'invited' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "admin_invite_invite_code_unique" UNIQUE("invite_code")
);
--> statement-breakpoint
CREATE TABLE "announcement" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"type" text DEFAULT 'info',
	"active" boolean DEFAULT true,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "area" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(150) NOT NULL,
	"slug" varchar(150) NOT NULL,
	"description" text,
	"parent_id" integer,
	"polygon" jsonb,
	"center_lat" text,
	"center_lng" text,
	"radius_km" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "area_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "seller_area_mapping" (
	"id" serial PRIMARY KEY NOT NULL,
	"seller_id" text NOT NULL,
	"area_id" integer NOT NULL,
	"override_radius_km" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp,
	"refresh_token_expires_at" timestamp,
	"scope" text,
	"password" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	"impersonated_by" text,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"phone_number" text,
	"phone_number_verified" boolean DEFAULT false,
	"login_verification" text DEFAULT 'otp_only' NOT NULL,
	"remember_trusted_device" boolean DEFAULT true NOT NULL,
	"auto_logout_minutes" integer DEFAULT 30 NOT NULL,
	"allow_multiple_login_devices" boolean DEFAULT false NOT NULL,
	"role" text DEFAULT 'consumer',
	"banned" boolean DEFAULT false,
	"ban_reason" text,
	"ban_expires" timestamp,
	"is_seller" boolean DEFAULT false,
	"seller_status" text,
	"business_type" text,
	"shop_address" text,
	"owner_name" text,
	"shop_name" text,
	"shop_slug" text,
	"shop_logo" text,
	"shop_opening_time" text,
	"shop_closing_time" text,
	"warehouse_name" text,
	"warehouse_slug" text,
	"warehouse_address" text,
	"shop_lat" text,
	"shop_lng" text,
	"warehouse_lat" text,
	"warehouse_lng" text,
	"can_accept_open_order" boolean DEFAULT false,
	"pending_otp_count" integer DEFAULT 0,
	"service_area" text,
	"warehouse_id" text,
	"shop_id" text,
	"shop_function" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email"),
	CONSTRAINT "user_phone_number_unique" UNIQUE("phone_number")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "brand_update" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"type" text DEFAULT 'info',
	"active" boolean DEFAULT true,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "brand" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(100) NOT NULL,
	"slug" varchar(100) NOT NULL,
	"logo" varchar(255),
	"sku_code" varchar(2),
	"short_code" varchar(8),
	"is_active" boolean DEFAULT true NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"owner_type" varchar(20),
	"owner_id" text,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "brand_sku_code_unique" UNIQUE("sku_code"),
	CONSTRAINT "brand_short_code_unique" UNIQUE("short_code")
);
--> statement-breakpoint
CREATE TABLE "cart" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"mode" "cart_mode",
	"direct_shop_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cart_item" (
	"id" serial PRIMARY KEY NOT NULL,
	"cart_id" integer NOT NULL,
	"product_id" integer NOT NULL,
	"variant_id" integer,
	"shop_id" text,
	"quantity" integer DEFAULT 1 NOT NULL,
	"price" numeric(10, 2) NOT NULL,
	"cylinder_sale_mode" "cylinder_sale_mode" DEFAULT 'new' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "carton_config" (
	"id" serial PRIMARY KEY NOT NULL,
	"variant_id" integer NOT NULL,
	"packs_per_carton" integer NOT NULL,
	"carton_weight_kg" numeric(12, 2) NOT NULL,
	"carton_price" numeric(10, 2) NOT NULL,
	"carton_cost_price" numeric(10, 2),
	"delivery_cost_per_carton" numeric(10, 2),
	"label" varchar(100),
	"is_default" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "carton" (
	"id" serial PRIMARY KEY NOT NULL,
	"carton_id" varchar(30) NOT NULL,
	"warehouse_id" text NOT NULL,
	"carton_config_id" integer,
	"variant_id" integer NOT NULL,
	"total_packs" integer NOT NULL,
	"total_weight_kg" numeric(12, 2) NOT NULL,
	"status" "carton_status" DEFAULT 'active' NOT NULL,
	"reserved_for_order_item_id" integer,
	"reserved_at" timestamp,
	"barcode" varchar(100),
	"qr_code" varchar(255),
	"broken_at" timestamp,
	"broken_by_id" text,
	"storage_area_id" integer,
	"note" text,
	"carton_price" numeric(10, 2),
	"delivery_cost_per_unit" numeric(10, 2),
	"carton_price_overridden" boolean DEFAULT false NOT NULL,
	"delivery_cost_overridden" boolean DEFAULT false NOT NULL,
	"override_reason" text,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "carton_carton_id_unique" UNIQUE("carton_id")
);
--> statement-breakpoint
CREATE TABLE "catalog_approval_request" (
	"id" serial PRIMARY KEY NOT NULL,
	"request_type" "catalog_approval_request_type" NOT NULL,
	"status" "catalog_approval_status" DEFAULT 'pending' NOT NULL,
	"requested_by" text NOT NULL,
	"payload" jsonb NOT NULL,
	"admin_note" text,
	"reviewed_by" text,
	"reviewed_at" timestamp,
	"created_entity_id" integer,
	"created_entity_snapshot" jsonb,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "catalog_variant" (
	"id" serial PRIMARY KEY NOT NULL,
	"global_sku" varchar(14) DEFAULT 'BKV-' || lpad(nextval('catalog_variant_global_sku_seq')::text, 10, '0') NOT NULL,
	"core_product_id" integer NOT NULL,
	"brand_id" integer,
	"variant_option_id" integer NOT NULL,
	"classification_code" varchar(20),
	"sku" varchar(32),
	"conversion_target_catalog_variant_id" integer,
	"conversion_ratio" numeric(12, 4),
	"configuration_state" varchar(24) DEFAULT 'configured' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "category" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(100) NOT NULL,
	"slug" varchar(100) NOT NULL,
	"image" varchar(255),
	"type_id" integer,
	"sku_code" varchar(2),
	"is_active" boolean DEFAULT true NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "category_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "sub_category" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(100) NOT NULL,
	"slug" varchar(100) NOT NULL,
	"category_id" integer NOT NULL,
	"image" varchar(255),
	"sku_code" varchar(2),
	"is_active" boolean DEFAULT true NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "sub_category_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "checkout_promotion" (
	"id" serial PRIMARY KEY NOT NULL,
	"owner_id" text NOT NULL,
	"code" varchar(40) NOT NULL,
	"name" varchar(120) NOT NULL,
	"audience" "checkout_promotion_audience" DEFAULT 'all' NOT NULL,
	"type" "checkout_promotion_type" NOT NULL,
	"value" numeric(12, 2) NOT NULL,
	"minimum_subtotal" numeric(12, 2) DEFAULT '0' NOT NULL,
	"maximum_discount" numeric(12, 2),
	"usage_limit" integer,
	"used_count" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"starts_at" timestamp,
	"ends_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "checkout_promotion_redemption" (
	"id" serial PRIMARY KEY NOT NULL,
	"promotion_id" integer NOT NULL,
	"order_id" integer NOT NULL,
	"user_id" text NOT NULL,
	"code_snapshot" varchar(40) NOT NULL,
	"discount_amount" numeric(12, 2) NOT NULL,
	"metadata" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "checkout_setting" (
	"owner_id" text PRIMARY KEY NOT NULL,
	"allow_self_pickup" boolean DEFAULT true NOT NULL,
	"allow_courier" boolean DEFAULT true NOT NULL,
	"allow_retail_deposits" boolean DEFAULT false NOT NULL,
	"default_shipping_fee" numeric(10, 2) DEFAULT '0' NOT NULL,
	"tax_percentage" numeric(5, 2) DEFAULT '0' NOT NULL,
	"wholesale_credit_days" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "combo_offer" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" varchar(255) NOT NULL,
	"description" text,
	"category" varchar(100) DEFAULT 'Weekly Offers',
	"banner_image" text,
	"discount_percentage" integer NOT NULL,
	"original_price" integer,
	"combo_price" integer NOT NULL,
	"products" text NOT NULL,
	"active" boolean DEFAULT true,
	"start_date" varchar(20),
	"end_date" varchar(20),
	"priority" integer DEFAULT 0,
	"badge" varchar(100),
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "complaint" (
	"id" serial PRIMARY KEY NOT NULL,
	"complaint_number" text NOT NULL,
	"user_id" text NOT NULL,
	"user_type" text DEFAULT 'customer' NOT NULL,
	"order_id" integer NOT NULL,
	"type" "complaint_type" DEFAULT 'delivery' NOT NULL,
	"priority" "complaint_priority" DEFAULT 'medium' NOT NULL,
	"status" "complaint_status" DEFAULT 'open' NOT NULL,
	"description" text NOT NULL,
	"user_comment" text,
	"assigned_admin_id" text,
	"delay_reason" text,
	"investigation_notes" text,
	"resolution" text,
	"compensation_amount" numeric(10, 2),
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"resolved_at" timestamp,
	"closed_at" timestamp,
	CONSTRAINT "complaint_complaint_number_unique" UNIQUE("complaint_number")
);
--> statement-breakpoint
CREATE TABLE "complaint_action_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"complaint_id" integer NOT NULL,
	"action" text NOT NULL,
	"performed_by" text NOT NULL,
	"note" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "complaint_reply" (
	"id" serial PRIMARY KEY NOT NULL,
	"complaint_id" integer NOT NULL,
	"user_id" text NOT NULL,
	"message" text NOT NULL,
	"is_admin_reply" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "consumer_price_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"variant_price_id" integer NOT NULL,
	"product_id" integer NOT NULL,
	"actor_id" text NOT NULL,
	"actor_name" text NOT NULL,
	"source" varchar(20) NOT NULL,
	"previous_price" numeric(10, 2) NOT NULL,
	"new_price" numeric(10, 2) NOT NULL,
	"previous_exchange_price" numeric(10, 2),
	"new_exchange_price" numeric(10, 2),
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "admin_product_generation_template" (
	"core_product_id" integer PRIMARY KEY NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"details" jsonb NOT NULL,
	"created_by_id" text,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core_product_identity" (
	"id" serial PRIMARY KEY NOT NULL,
	"sku" varchar(20) NOT NULL,
	"catalog_code" varchar(32) NOT NULL,
	"short_code" varchar(8),
	"name" varchar(150) NOT NULL,
	"slug" varchar(150) NOT NULL,
	"description" text,
	"image" varchar(255) NOT NULL,
	"category_id" integer NOT NULL,
	"sub_category_id" integer,
	"created_by_id" text,
	"creator_source" "catalog_creator_source" DEFAULT 'admin' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"brand_creation_mode" "brand_creation_mode" DEFAULT 'batch' NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "core_product_identity_catalog_code_unique" UNIQUE("catalog_code"),
	CONSTRAINT "core_product_identity_short_code_unique" UNIQUE("short_code"),
	CONSTRAINT "core_product_identity_name_unique" UNIQUE("name"),
	CONSTRAINT "core_product_identity_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "shop_product_generation_template" (
	"id" serial PRIMARY KEY NOT NULL,
	"core_product_id" integer NOT NULL,
	"shop_id" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"source_admin_template_version" integer,
	"details" jsonb NOT NULL,
	"created_by_id" text,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "warehouse_product_generation_template" (
	"id" serial PRIMARY KEY NOT NULL,
	"core_product_id" integer NOT NULL,
	"warehouse_id" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"source_admin_template_version" integer,
	"details" jsonb NOT NULL,
	"created_by_id" text,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "customer_assignment" (
	"id" serial PRIMARY KEY NOT NULL,
	"warehouse_id" text NOT NULL,
	"customer_id" text NOT NULL,
	"salesman_id" text NOT NULL,
	"assigned_at" timestamp DEFAULT now() NOT NULL,
	"assigned_by" text,
	CONSTRAINT "customer_assignment_warehouse_customer_unique" UNIQUE("warehouse_id","customer_id")
);
--> statement-breakpoint
CREATE TABLE "customer_home_tab" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(150) NOT NULL,
	"slug" varchar(150) NOT NULL,
	"description" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "customer_home_tab_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "customer_home_tab_product" (
	"id" serial PRIMARY KEY NOT NULL,
	"tab_id" integer NOT NULL,
	"name" varchar(150) NOT NULL,
	"description" text,
	"image" varchar(255) NOT NULL,
	"price" numeric(10, 2) NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "damage_entry" (
	"id" serial PRIMARY KEY NOT NULL,
	"entry_no" text NOT NULL,
	"shop_id" text NOT NULL,
	"damage_type" "damage_type" NOT NULL,
	"description" text,
	"proof_images" text[] DEFAULT '{}' NOT NULL,
	"total_qty" integer DEFAULT 0 NOT NULL,
	"total_loss_value" numeric(12, 2) DEFAULT '0' NOT NULL,
	"entered_by_name" text,
	"entry_date" date NOT NULL,
	"status" "damage_status" DEFAULT 'active' NOT NULL,
	"created_by_id" text,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "damage_entry_entry_no_unique" UNIQUE("entry_no")
);
--> statement-breakpoint
CREATE TABLE "damage_entry_item" (
	"id" serial PRIMARY KEY NOT NULL,
	"damage_entry_id" integer NOT NULL,
	"inventory_id" integer NOT NULL,
	"variant_id" integer NOT NULL,
	"qty" integer NOT NULL,
	"unit_price" numeric(10, 2) DEFAULT '0' NOT NULL,
	"total_value" numeric(12, 2) DEFAULT '0' NOT NULL,
	"note" text
);
--> statement-breakpoint
CREATE TABLE "day_close" (
	"id" serial PRIMARY KEY NOT NULL,
	"owner_id" text NOT NULL,
	"owner_type" "ledger_owner_type" NOT NULL,
	"business_date" date NOT NULL,
	"system_cash" numeric(14, 2) NOT NULL,
	"counted_cash" numeric(14, 2) NOT NULL,
	"difference" numeric(14, 2) NOT NULL,
	"closed_by_id" text,
	"closed_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "delivery_area" (
	"id" serial PRIMARY KEY NOT NULL,
	"warehouse_id" text NOT NULL,
	"name" varchar(150) NOT NULL,
	"slug" varchar(150) NOT NULL,
	"description" text,
	"polygon" jsonb,
	"center_lat" text,
	"center_lng" text,
	"radius_km" text,
	"status" "delivery_area_status" DEFAULT 'active' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "delivery_schedule" (
	"id" serial PRIMARY KEY NOT NULL,
	"area_id" integer NOT NULL,
	"warehouse_id" text NOT NULL,
	"day_of_week" integer NOT NULL,
	"default_rider_id" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "delivery_kpi" (
	"id" serial PRIMARY KEY NOT NULL,
	"deliveryman_id" text NOT NULL,
	"date" date NOT NULL,
	"total_deliveries" integer DEFAULT 0 NOT NULL,
	"successful" integer DEFAULT 0 NOT NULL,
	"failed" integer DEFAULT 0 NOT NULL,
	"total_cash_collected" numeric(10, 2) DEFAULT '0' NOT NULL,
	"total_digital_collected" numeric(10, 2) DEFAULT '0' NOT NULL,
	"expected_total" numeric(10, 2) DEFAULT '0' NOT NULL,
	"total_packs_collected" integer DEFAULT 0 NOT NULL,
	"total_packs_verified" integer DEFAULT 0 NOT NULL,
	"avg_delivery_time_mins" integer,
	"total_distance_km" numeric(10, 2),
	"success_rate" numeric(5, 2),
	"on_time_rate" numeric(5, 2),
	"fraud_flags" integer DEFAULT 0 NOT NULL,
	"flag_notes" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "delivery_location_ping" (
	"id" serial PRIMARY KEY NOT NULL,
	"group_id" integer NOT NULL,
	"deliveryman_id" text NOT NULL,
	"lat" numeric(10, 7) NOT NULL,
	"lng" numeric(10, 7) NOT NULL,
	"accuracy" numeric(8, 2),
	"speed" numeric(6, 2),
	"battery_level" integer,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "delivery_rule" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(150),
	"area" varchar(100),
	"area_id" integer,
	"min_weight_kg" numeric(10, 2),
	"max_weight_kg" numeric(10, 2),
	"base_cost" numeric(10, 2) DEFAULT '0' NOT NULL,
	"per_kg_cost" numeric(10, 2) DEFAULT '0' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"note" text,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "delivery_group" (
	"id" serial PRIMARY KEY NOT NULL,
	"group_name" text NOT NULL,
	"deliveryman_id" text,
	"warehouse_id" text,
	"shop_id" text,
	"vehicle_type" "invoice_vehicle_type",
	"expected_delivery_at" timestamp,
	"status" "delivery_group_status" DEFAULT 'assigned' NOT NULL,
	"total_invoices" integer DEFAULT 0 NOT NULL,
	"completed_invoices" integer DEFAULT 0 NOT NULL,
	"notes" text,
	"start_lat" numeric(10, 7),
	"start_lng" numeric(10, 7),
	"end_lat" numeric(10, 7),
	"end_lng" numeric(10, 7),
	"started_at" timestamp,
	"total_cash_collected" numeric(10, 2) DEFAULT '0' NOT NULL,
	"total_digital_collected" numeric(10, 2) DEFAULT '0' NOT NULL,
	"expected_total" numeric(10, 2) DEFAULT '0' NOT NULL,
	"cash_reconciled" boolean DEFAULT false NOT NULL,
	"pack_reconciled" boolean DEFAULT false NOT NULL,
	"supervisor_approval" "supervisor_approval" DEFAULT 'pending' NOT NULL,
	"supervisor_note" text,
	"approved_by" text,
	"approved_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"assigned_at" timestamp,
	"completed_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "delivery_group_invoice" (
	"id" serial PRIMARY KEY NOT NULL,
	"group_id" integer NOT NULL,
	"invoice_id" integer NOT NULL,
	"sequence" integer DEFAULT 0 NOT NULL,
	"status" "delivery_invoice_status" DEFAULT 'pending' NOT NULL,
	"delivered_at" timestamp,
	"failed_reason" text,
	"delivery_photo" text,
	"delivery_otp" text,
	"delivery_lat" numeric(10, 7),
	"delivery_lng" numeric(10, 7),
	"payment_method" "payment_collection_method",
	"amount_collected" numeric(10, 2) DEFAULT '0' NOT NULL,
	"transaction_id" text,
	"failed_photo" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "document_sequence" (
	"key" varchar(40) PRIMARY KEY NOT NULL,
	"value" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "empty_pack" (
	"id" serial PRIMARY KEY NOT NULL,
	"delivery_group_invoice_id" integer,
	"shop_id" text,
	"invoice_id" integer,
	"order_item_id" integer,
	"variant_id" integer,
	"brand_id" integer,
	"pack_description" text,
	"quantity_collected" integer DEFAULT 0 NOT NULL,
	"photo_proof" text,
	"status" "empty_pack_status" DEFAULT 'collected' NOT NULL,
	"submitted_to" text,
	"verified_by" text,
	"deposit_amount" numeric(10, 2) DEFAULT '0' NOT NULL,
	"notes" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"submitted_at" timestamp,
	"verified_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "empty_pack_movement" (
	"id" serial PRIMARY KEY NOT NULL,
	"owner_type" "inventory_owner_type" NOT NULL,
	"owner_id" text NOT NULL,
	"variant_id" integer NOT NULL,
	"movement_type" "empty_pack_movement_type" NOT NULL,
	"quantity" integer NOT NULL,
	"order_id" integer,
	"order_item_id" integer,
	"source_key" text,
	"notes" text,
	"created_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "empty_pack_stock" (
	"id" serial PRIMARY KEY NOT NULL,
	"owner_type" "inventory_owner_type" NOT NULL,
	"owner_id" text NOT NULL,
	"variant_id" integer NOT NULL,
	"available_qty" integer DEFAULT 0 NOT NULL,
	"damaged_qty" integer DEFAULT 0 NOT NULL,
	"returned_qty" integer DEFAULT 0 NOT NULL,
	"applied_to_sales_qty" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "estimate" (
	"id" serial PRIMARY KEY NOT NULL,
	"estimate_number" text NOT NULL,
	"customer_id" text NOT NULL,
	"salesman_id" text,
	"created_by" text,
	"warehouse_id" text,
	"subtotal" numeric(10, 2) NOT NULL,
	"discount" numeric(10, 2) DEFAULT '0' NOT NULL,
	"discount_percent" numeric(5, 2) DEFAULT '0' NOT NULL,
	"discount_type" "estimate_discount_type" DEFAULT 'percent' NOT NULL,
	"vat" numeric(10, 2) DEFAULT '0' NOT NULL,
	"total" numeric(10, 2) NOT NULL,
	"attachment_url" text,
	"attachment_name" varchar(255),
	"status" "estimate_status" DEFAULT 'draft' NOT NULL,
	"valid_until" date,
	"notes" text,
	"converted_order_id" integer,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"sent_at" timestamp,
	"approved_at" timestamp,
	"rejected_at" timestamp,
	"converted_at" timestamp,
	CONSTRAINT "estimate_estimate_number_unique" UNIQUE("estimate_number")
);
--> statement-breakpoint
CREATE TABLE "estimate_item" (
	"id" serial PRIMARY KEY NOT NULL,
	"estimate_id" integer NOT NULL,
	"product_id" integer NOT NULL,
	"variant_id" integer,
	"product_name" text NOT NULL,
	"product_image" text,
	"product_size" text,
	"quantity" integer NOT NULL,
	"unit_price" numeric(10, 2) NOT NULL,
	"discount" numeric(10, 2) DEFAULT '0' NOT NULL,
	"total_price" numeric(10, 2) NOT NULL,
	"cylinder_sale_mode" "cylinder_sale_mode" DEFAULT 'new' NOT NULL,
	"new_unit_price" numeric(10, 2),
	"exchange_credit_amount" numeric(10, 2) DEFAULT '0' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "expense_category" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(100) NOT NULL,
	"slug" varchar(100) NOT NULL,
	"is_system" boolean DEFAULT false NOT NULL,
	"owner_id" text,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "expense" (
	"id" serial PRIMARY KEY NOT NULL,
	"expense_number" varchar(30) NOT NULL,
	"title" varchar(200) NOT NULL,
	"category_id" integer NOT NULL,
	"payee_id" integer,
	"amount" numeric(12, 2) NOT NULL,
	"payment_date" date NOT NULL,
	"payment_method" "expense_payment_method" NOT NULL,
	"reference_no" varchar(100),
	"attachment" text,
	"note" text,
	"owner_id" text NOT NULL,
	"owner_type" "owner_type" NOT NULL,
	"is_voided" boolean DEFAULT false NOT NULL,
	"void_reason" text,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "expense_owner_number_unique" UNIQUE("owner_id","expense_number")
);
--> statement-breakpoint
CREATE TABLE "finance_account" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" varchar(80) NOT NULL,
	"name" varchar(180) NOT NULL,
	"account_type" "finance_account_type" NOT NULL,
	"normal_balance" "finance_normal_balance" NOT NULL,
	"category_id" integer NOT NULL,
	"parent_account_id" integer,
	"owner_id" text,
	"owner_type" "finance_owner_type",
	"balance_sheet_line" "balance_sheet_line",
	"profit_and_loss_line" "profit_and_loss_line",
	"opening_balance" numeric(14, 2) DEFAULT '0' NOT NULL,
	"current_balance" numeric(14, 2) DEFAULT '0' NOT NULL,
	"description" text,
	"is_system" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"is_payment_account" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "finance_category" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" varchar(80) NOT NULL,
	"name" varchar(160) NOT NULL,
	"account_type" "finance_account_type" NOT NULL,
	"description" text,
	"owner_id" text,
	"owner_type" "finance_owner_type",
	"is_system" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "finance_payment_account" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" varchar(80) NOT NULL,
	"name" varchar(180) NOT NULL,
	"account_number" varchar(80),
	"provider_name" varchar(120),
	"type" "finance_payment_account_type" NOT NULL,
	"finance_account_id" integer NOT NULL,
	"owner_id" text NOT NULL,
	"owner_type" "finance_owner_type" NOT NULL,
	"opening_balance" numeric(14, 2) DEFAULT '0' NOT NULL,
	"current_balance" numeric(14, 2) DEFAULT '0' NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "financial_ledger" (
	"id" serial PRIMARY KEY NOT NULL,
	"entry_type" "financial_ledger_entry_type" NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"direction" "financial_ledger_direction" NOT NULL,
	"balance_before" numeric(14, 2),
	"balance_after" numeric(14, 2),
	"reference_type" "financial_ledger_ref_type" NOT NULL,
	"reference_id" integer NOT NULL,
	"description" text,
	"owner_id" text NOT NULL,
	"owner_type" "ledger_owner_type" NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "inventory" (
	"id" serial PRIMARY KEY NOT NULL,
	"owner_type" "inventory_owner_type" NOT NULL,
	"owner_id" text NOT NULL,
	"variant_id" integer NOT NULL,
	"available_qty" numeric(12, 2) DEFAULT '0' NOT NULL,
	"reserved_qty" numeric(12, 2) DEFAULT '0' NOT NULL,
	"retail_price" numeric(10, 2),
	"price_updated_at" timestamp,
	"in_carton_qty" numeric(12, 2) DEFAULT '0' NOT NULL,
	"active_carton_count" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "inventory_movement" (
	"id" serial PRIMARY KEY NOT NULL,
	"owner_type" "inventory_owner_type" NOT NULL,
	"owner_id" text NOT NULL,
	"variant_id" integer NOT NULL,
	"direction" "inventory_movement_direction" NOT NULL,
	"reason" "inventory_movement_reason" NOT NULL,
	"quantity" numeric(14, 4) NOT NULL,
	"unit" varchar(30) NOT NULL,
	"unit_cost" numeric(14, 4),
	"total_cost" numeric(14, 2),
	"quantity_before" numeric(14, 4),
	"quantity_after" numeric(14, 4),
	"order_id" integer,
	"order_item_id" integer,
	"purchase_id" integer,
	"purchase_item_id" integer,
	"reverses_movement_id" integer,
	"reference" varchar(180),
	"batch_no" varchar(100),
	"manufactured_code" varchar(100),
	"manufacture_date" date,
	"expiry_date" date,
	"note" text,
	"idempotency_key" varchar(180) NOT NULL,
	"created_by_id" text,
	"occurred_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "invite" (
	"id" serial PRIMARY KEY NOT NULL,
	"invite_code" varchar(20) NOT NULL,
	"inviter_user_id" text NOT NULL,
	"invited_phone" varchar(20) NOT NULL,
	"invited_user_id" text,
	"user_type" varchar(20) DEFAULT 'retailer' NOT NULL,
	"status" varchar(20) DEFAULT 'invited' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "invite_invite_code_unique" UNIQUE("invite_code")
);
--> statement-breakpoint
CREATE TABLE "invoice" (
	"id" serial PRIMARY KEY NOT NULL,
	"invoice_number" text NOT NULL,
	"order_id" integer NOT NULL,
	"customer_id" text NOT NULL,
	"parent_invoice_id" integer,
	"split_sequence" integer,
	"invoice_type" "invoice_type" DEFAULT 'main' NOT NULL,
	"payment_status" "invoice_payment_status" DEFAULT 'unpaid' NOT NULL,
	"delivery_status" "invoice_delivery_status" DEFAULT 'not_assigned' NOT NULL,
	"cancel_kind" varchar(20),
	"fulfillment_mode" "invoice_fulfillment_mode",
	"completion_otp" text,
	"completion_otp_generated_at" timestamp,
	"completion_otp_verified_at" timestamp,
	"settled_at" timestamp,
	"deliveryman_id" text,
	"vehicle_type" "invoice_vehicle_type",
	"vehicle_info" text,
	"expected_delivery_at" timestamp,
	"subtotal" numeric(10, 2) NOT NULL,
	"discount_amount" numeric(10, 2) DEFAULT '0' NOT NULL,
	"product_discount" numeric(10, 2) DEFAULT '0' NOT NULL,
	"coupon_discount" numeric(10, 2) DEFAULT '0' NOT NULL,
	"reward_discount" numeric(10, 2) DEFAULT '0' NOT NULL,
	"delivery_charge" numeric(10, 2) DEFAULT '0' NOT NULL,
	"shipping_charge" numeric(10, 2) DEFAULT '0' NOT NULL,
	"other_charge" numeric(10, 2) DEFAULT '0' NOT NULL,
	"tax_amount" numeric(10, 2) DEFAULT '0' NOT NULL,
	"grand_total" numeric(10, 2) NOT NULL,
	"paid_amount" numeric(10, 2) DEFAULT '0' NOT NULL,
	"due_amount" numeric(10, 2) DEFAULT '0' NOT NULL,
	"return_amount" numeric(10, 2) DEFAULT '0' NOT NULL,
	"promotion_code" varchar(40),
	"payment_plan" "order_payment_plan" DEFAULT 'pay_later' NOT NULL,
	"payment_due_at" timestamp,
	"billed_name" text,
	"billed_phone" text,
	"billed_email" text,
	"handoff_balance" numeric(10, 2) DEFAULT '0' NOT NULL,
	"handoff_payment_method" varchar(30),
	"handoff_payment_reference" varchar(150),
	"handoff_adjusted_at" timestamp,
	"customer_notes" text,
	"admin_notes" text,
	"proofs" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"approved_at" timestamp,
	"delivered_at" timestamp,
	"received_at" timestamp,
	CONSTRAINT "invoice_invoice_number_unique" UNIQUE("invoice_number")
);
--> statement-breakpoint
CREATE TABLE "invoice_item" (
	"id" serial PRIMARY KEY NOT NULL,
	"invoice_id" integer NOT NULL,
	"order_item_id" integer,
	"product_id" integer NOT NULL,
	"variant_id" integer,
	"product_name" text NOT NULL,
	"product_sku" text,
	"product_image" text,
	"quantity" integer NOT NULL,
	"quantity_unit" varchar(20),
	"inventory_unit" varchar(20),
	"conversion_factor" numeric(12, 4),
	"inventory_qty" numeric(12, 2),
	"unit_price" numeric(10, 2) NOT NULL,
	"line_total" numeric(10, 2) NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "item_request" (
	"id" serial PRIMARY KEY NOT NULL,
	"request_number" text NOT NULL,
	"customer_id" text NOT NULL,
	"item_name" text NOT NULL,
	"brand" text,
	"category" text,
	"quantity" integer DEFAULT 1 NOT NULL,
	"description" text,
	"image" varchar(500),
	"status" "item_request_status" DEFAULT 'pending' NOT NULL,
	"admin_response" text,
	"suggested_product_id" integer,
	"processed_by_id" text,
	"processed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "item_request_request_number_unique" UNIQUE("request_number")
);
--> statement-breakpoint
CREATE TABLE "journal_entry" (
	"id" serial PRIMARY KEY NOT NULL,
	"journal_number" varchar(40) NOT NULL,
	"owner_id" text NOT NULL,
	"owner_type" "finance_owner_type" NOT NULL,
	"transaction_type" "journal_transaction_type" NOT NULL,
	"source_type" "journal_source_type" NOT NULL,
	"source_id" varchar(120),
	"transaction_date" date NOT NULL,
	"memo" text,
	"status" "journal_entry_status" DEFAULT 'posted' NOT NULL,
	"created_by_id" text,
	"posted_at" timestamp DEFAULT now() NOT NULL,
	"voided_at" timestamp,
	"void_reason" text,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "journal_entry_journal_number_unique" UNIQUE("journal_number")
);
--> statement-breakpoint
CREATE TABLE "journal_line" (
	"id" serial PRIMARY KEY NOT NULL,
	"journal_entry_id" integer NOT NULL,
	"finance_account_id" integer NOT NULL,
	"account_code" varchar(80) NOT NULL,
	"account_name" varchar(180) NOT NULL,
	"account_type" "finance_account_type" NOT NULL,
	"normal_balance" "finance_normal_balance" NOT NULL,
	"debit" numeric(14, 2) DEFAULT '0' NOT NULL,
	"credit" numeric(14, 2) DEFAULT '0' NOT NULL,
	"memo" text,
	"line_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "kyc_verification" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"admin_notes" text,
	"reviewed_by" text,
	"reviewed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "landing_pricing_plan" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"subtitle" text,
	"price_monthly" integer NOT NULL,
	"price_yearly" integer,
	"features" json DEFAULT '[]'::json,
	"is_popular" boolean DEFAULT false,
	"cta_text" text DEFAULT 'Choose Plan',
	"sort_order" integer DEFAULT 0,
	"active" boolean DEFAULT true,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "retailer_subscription" (
	"id" text PRIMARY KEY NOT NULL,
	"shop_id" text NOT NULL,
	"plan_id" text NOT NULL,
	"purchase_id" text,
	"plan_code" text NOT NULL,
	"plan_name" text NOT NULL,
	"duration_months" integer,
	"amount_minor" integer NOT NULL,
	"currency" text DEFAULT 'BDT' NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone,
	"is_current" boolean DEFAULT true NOT NULL,
	"superseded_at" timestamp with time zone,
	"source" text NOT NULL,
	"auto_renew" boolean DEFAULT false NOT NULL,
	"next_billing_at" timestamp with time zone,
	CONSTRAINT "retailer_subscription_purchase_id_unique" UNIQUE("purchase_id"),
	CONSTRAINT "retailer_subscription_terms_check" CHECK ("retailer_subscription"."currency" = 'BDT' AND NOT "retailer_subscription"."auto_renew" AND "retailer_subscription"."next_billing_at" IS NULL AND (("retailer_subscription"."plan_code" = 'free' AND "retailer_subscription"."duration_months" IS NULL AND "retailer_subscription"."amount_minor" = 0 AND "retailer_subscription"."expires_at" IS NULL AND "retailer_subscription"."purchase_id" IS NULL) OR ("retailer_subscription"."plan_code" <> 'free' AND "retailer_subscription"."duration_months" IS NOT NULL AND "retailer_subscription"."duration_months" IN (1,6,12) AND "retailer_subscription"."amount_minor" > 0 AND "retailer_subscription"."expires_at" IS NOT NULL AND "retailer_subscription"."expires_at" > "retailer_subscription"."starts_at" AND "retailer_subscription"."purchase_id" IS NOT NULL)))
);
--> statement-breakpoint
CREATE TABLE "retailer_subscription_plan" (
	"id" text PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"duration_months" integer,
	"amount_minor" integer NOT NULL,
	"currency" text DEFAULT 'BDT' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "retailer_subscription_plan_code_unique" UNIQUE("code"),
	CONSTRAINT "retailer_subscription_plan_terms_check" CHECK ("retailer_subscription_plan"."currency" = 'BDT' AND (("retailer_subscription_plan"."code" = 'free' AND "retailer_subscription_plan"."duration_months" IS NULL AND "retailer_subscription_plan"."amount_minor" = 0 AND "retailer_subscription_plan"."active") OR ("retailer_subscription_plan"."code" <> 'free' AND "retailer_subscription_plan"."duration_months" IS NOT NULL AND "retailer_subscription_plan"."duration_months" IN (1,6,12) AND "retailer_subscription_plan"."amount_minor" > 0 AND "retailer_subscription_plan"."amount_minor" <= 100000000)))
);
--> statement-breakpoint
CREATE TABLE "retailer_subscription_purchase" (
	"id" text PRIMARY KEY NOT NULL,
	"shop_id" text NOT NULL,
	"plan_id" text NOT NULL,
	"plan_code" text NOT NULL,
	"plan_name" text NOT NULL,
	"plan_version" integer NOT NULL,
	"duration_months" integer NOT NULL,
	"amount_minor" integer NOT NULL,
	"currency" text DEFAULT 'BDT' NOT NULL,
	"provider" text DEFAULT 'dummy' NOT NULL,
	"previous_term_id" text NOT NULL,
	"quote_expires_at" timestamp with time zone NOT NULL,
	"confirmed_at" timestamp with time zone,
	"idempotency_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "retailer_subscription_purchase_terms_check" CHECK ("retailer_subscription_purchase"."provider" = 'dummy' AND "retailer_subscription_purchase"."currency" = 'BDT' AND "retailer_subscription_purchase"."duration_months" IN (1,6,12) AND "retailer_subscription_purchase"."amount_minor" > 0 AND (("retailer_subscription_purchase"."confirmed_at" IS NULL AND "retailer_subscription_purchase"."idempotency_key" IS NULL) OR ("retailer_subscription_purchase"."confirmed_at" IS NOT NULL AND "retailer_subscription_purchase"."idempotency_key" IS NOT NULL)))
);
--> statement-breakpoint
CREATE TABLE "marketing_material" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"type" text NOT NULL,
	"category" text DEFAULT 'shop_branding',
	"design_file_url" text,
	"size_format" text,
	"description" text,
	"stock_quantity" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "marketing_material_request" (
	"id" text PRIMARY KEY NOT NULL,
	"request_number" text NOT NULL,
	"material_id" text NOT NULL,
	"requested_by_user_id" text NOT NULL,
	"user_type" text NOT NULL,
	"quantity" integer NOT NULL,
	"delivery_type" text DEFAULT 'courier' NOT NULL,
	"payment_type" text DEFAULT 'free' NOT NULL,
	"payment_amount" integer DEFAULT 0,
	"delivery_address" text,
	"delivery_contact" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"admin_note" text,
	"reviewed_by_user_id" text,
	"reviewed_at" timestamp,
	"dispatched_at" timestamp,
	"delivered_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "marketing_material_request_request_number_unique" UNIQUE("request_number")
);
--> statement-breakpoint
CREATE TABLE "offer" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" varchar(255) NOT NULL,
	"description" text,
	"type" varchar(100) DEFAULT 'Weekly Offers' NOT NULL,
	"discount_percentage" integer NOT NULL,
	"original_price" integer,
	"combo_price" integer,
	"image_url" text,
	"banner_image" text,
	"products" text,
	"target_products" text,
	"active" boolean DEFAULT true,
	"start_date" varchar(20),
	"end_date" varchar(20),
	"priority" integer DEFAULT 0,
	"badge" varchar(100),
	"target_area_ids" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "offer_template" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" varchar(40) NOT NULL,
	"name" varchar(255) NOT NULL,
	"description" text,
	"type" varchar(30) NOT NULL,
	"combo_rule" varchar(30),
	"buy_products" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"get_products" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"benefit_type" varchar(40) NOT NULL,
	"benefit_value" numeric(12, 2),
	"apply_on" varchar(30) DEFAULT 'product' NOT NULL,
	"target_selection" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"target_retailers" boolean DEFAULT true NOT NULL,
	"target_wholesalers" boolean DEFAULT true NOT NULL,
	"apply_locations" jsonb DEFAULT '["all_stores"]'::jsonb NOT NULL,
	"minimum_order_amount" numeric(12, 2) DEFAULT '0' NOT NULL,
	"max_use_per_order" integer DEFAULT 1 NOT NULL,
	"max_use_per_customer" integer DEFAULT 1 NOT NULL,
	"total_usage_limit" integer,
	"start_date" timestamp,
	"end_date" timestamp,
	"status" varchar(20) DEFAULT 'draft' NOT NULL,
	"used_by_count" integer DEFAULT 0 NOT NULL,
	"active_offers_created" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "open_order_bid" (
	"id" serial PRIMARY KEY NOT NULL,
	"sub_order_id" integer NOT NULL,
	"shop_id" text NOT NULL,
	"rank" integer DEFAULT 0 NOT NULL,
	"distance_km" numeric(8, 2),
	"status" "open_order_bid_status" DEFAULT 'available' NOT NULL,
	"locked_at" timestamp,
	"submitted_at" timestamp,
	"expires_at" timestamp,
	"timeout_seconds" integer DEFAULT 100 NOT NULL,
	"delivery_charge" numeric(10, 2),
	"item_subtotal" numeric(10, 2),
	"discount_type" "open_order_discount_type",
	"discount_value" numeric(10, 2),
	"discount_amount" numeric(10, 2),
	"total_bid" numeric(10, 2),
	"price_frozen_at" timestamp,
	"reservation_held" boolean DEFAULT false NOT NULL,
	"reservation_state" "open_order_reservation_state" DEFAULT 'none' NOT NULL,
	"reservation_released_at" timestamp,
	"is_winner" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "open_order_bid_item" (
	"id" serial PRIMARY KEY NOT NULL,
	"bid_id" integer NOT NULL,
	"order_item_id" integer NOT NULL,
	"inventory_id" integer,
	"platform_price" numeric(10, 2) NOT NULL,
	"seller_price" numeric(10, 2),
	"seller_new_price" numeric(10, 2),
	"exchange_credit_amount" numeric(10, 2) DEFAULT '0' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "order" (
	"id" serial PRIMARY KEY NOT NULL,
	"order_number" text NOT NULL,
	"user_id" text NOT NULL,
	"order_type" "b2b_order_type" DEFAULT 'b2c' NOT NULL,
	"order_source" "order_source" DEFAULT 'direct' NOT NULL,
	"shop_id" text,
	"warehouse_id" text,
	"is_open_order" boolean DEFAULT false NOT NULL,
	"parent_order_id" integer,
	"sub_order_label" text,
	"broadcast_expires_at" timestamp,
	"selection_expires_at" timestamp,
	"open_order_outcome" "open_order_outcome",
	"consumer_area_id" integer,
	"matched_area_id" integer,
	"location_lat" text,
	"location_lng" text,
	"subtotal" numeric(10, 2) NOT NULL,
	"shipping_cost" numeric(10, 2) DEFAULT '0' NOT NULL,
	"discount" numeric(10, 2) DEFAULT '0' NOT NULL,
	"total" numeric(10, 2) NOT NULL,
	"product_discount" numeric(10, 2) DEFAULT '0' NOT NULL,
	"coupon_discount" numeric(10, 2) DEFAULT '0' NOT NULL,
	"reward_discount" numeric(10, 2) DEFAULT '0' NOT NULL,
	"tax_amount" numeric(10, 2) DEFAULT '0' NOT NULL,
	"delivery_fee" numeric(10, 2) DEFAULT '0' NOT NULL,
	"shipping_fee" numeric(10, 2) DEFAULT '0' NOT NULL,
	"other_charge" numeric(10, 2) DEFAULT '0' NOT NULL,
	"charge_rates" jsonb,
	"paid_amount" numeric(10, 2) DEFAULT '0' NOT NULL,
	"due_amount" numeric(10, 2) DEFAULT '0' NOT NULL,
	"return_amount" numeric(10, 2) DEFAULT '0' NOT NULL,
	"promotion_code" varchar(40),
	"previous_total" numeric(10, 2),
	"total_price_changed_at" timestamp,
	"confirmed_subtotal" numeric(10, 2),
	"confirmed_total" numeric(10, 2),
	"status" "order_status" DEFAULT 'pending' NOT NULL,
	"payment_status" "payment_status" DEFAULT 'pending' NOT NULL,
	"payment_method" "payment_method" DEFAULT 'cash_on_delivery',
	"payment_plan" "order_payment_plan" DEFAULT 'pay_later' NOT NULL,
	"payment_due_at" timestamp,
	"credit_days" integer,
	"delivery_mode" "order_delivery_mode" DEFAULT 'courier' NOT NULL,
	"checkout_quote_version" varchar(80),
	"checkout_quote_expires_at" timestamp,
	"checkout_idempotency_key" varchar(100),
	"shipping_name" text NOT NULL,
	"shipping_phone" text NOT NULL,
	"shipping_email" text,
	"shipping_address" text NOT NULL,
	"shipping_city" text NOT NULL,
	"shipping_area" text,
	"shipping_postal_code" text,
	"invoice_name" text,
	"invoice_phone" text,
	"invoice_email" text,
	"customer_note" text,
	"admin_note" text,
	"buyer_proofs" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"tracking_id" varchar(100),
	"rider_name" varchar(150),
	"rider_phone" varchar(20),
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"confirmed_at" timestamp,
	"shipped_at" timestamp,
	"delivered_at" timestamp,
	"received_at" timestamp,
	"seller_stock_consumed_at" timestamp,
	"cancelled_at" timestamp,
	"cancel_kind" varchar(20),
	"admin_modified_at" timestamp,
	"modified_by_warehouse_at" timestamp,
	"modification_accepted_at" timestamp,
	"modification_rejected_at" timestamp,
	"processing_started_at" timestamp,
	"packing_started_at" timestamp,
	"ready_at" timestamp,
	CONSTRAINT "order_order_number_unique" UNIQUE("order_number")
);
--> statement-breakpoint
CREATE TABLE "order_item" (
	"id" serial PRIMARY KEY NOT NULL,
	"order_id" integer NOT NULL,
	"product_id" integer NOT NULL,
	"variant_id" integer,
	"product_name" text NOT NULL,
	"product_image" text NOT NULL,
	"product_size" text NOT NULL,
	"quantity" integer NOT NULL,
	"unit_price" numeric(10, 2) NOT NULL,
	"total_price" numeric(10, 2) NOT NULL,
	"cylinder_sale_mode" "cylinder_sale_mode" DEFAULT 'new' NOT NULL,
	"new_unit_price" numeric(10, 2),
	"exchange_credit_amount" numeric(10, 2) DEFAULT '0' NOT NULL,
	"expected_empty_pack_qty" integer DEFAULT 0 NOT NULL,
	"collected_empty_pack_qty" integer DEFAULT 0 NOT NULL,
	"converted_to_new_qty" integer DEFAULT 0 NOT NULL,
	"modified_qty" integer,
	"modified_unit_price" numeric(10, 2),
	"delivered_qty" integer DEFAULT 0,
	"returned_qty" integer DEFAULT 0 NOT NULL,
	"received_qty" integer,
	"supply_mode" varchar(20),
	"target_variant_id" integer,
	"conversion_status" varchar(20) DEFAULT 'pending',
	"converted_qty" numeric(12, 2),
	"quantity_unit" varchar(20),
	"inventory_unit" varchar(20),
	"conversion_factor" numeric(12, 4),
	"inventory_qty" numeric(12, 2),
	"catalog_variant_id" integer,
	"global_sku_snapshot" varchar(14),
	"source_sku_snapshot" varchar(100),
	"target_sku_snapshot" varchar(100),
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "order_return" (
	"id" serial PRIMARY KEY NOT NULL,
	"order_id" integer NOT NULL,
	"invoice_id" integer,
	"user_id" text NOT NULL,
	"submitted_by" text,
	"processed_by" text,
	"reason" text NOT NULL,
	"return_type" "return_type" DEFAULT 'full' NOT NULL,
	"items" jsonb,
	"total_amount" numeric(10, 2) NOT NULL,
	"refund_type" "refund_type",
	"status" "return_status" DEFAULT 'pending' NOT NULL,
	"return_ref" text,
	"return_date" date,
	"settlement" "return_settlement",
	"settlement_amount" numeric(10, 2),
	"collected_at" timestamp,
	"collected_by" text,
	"requested_by_buyer" boolean DEFAULT false NOT NULL,
	"reference_kind" varchar(10),
	"notes" text,
	"admin_notes" text,
	"attachments" jsonb,
	"restocked" integer DEFAULT 0,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"processed_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "payee" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(150) NOT NULL,
	"contact_person" varchar(150),
	"phone" varchar(20) NOT NULL,
	"email" varchar(150),
	"address" text,
	"notes" text,
	"added_by" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payment" (
	"id" serial PRIMARY KEY NOT NULL,
	"order_id" integer,
	"purchase_id" integer,
	"transaction_id" varchar(255),
	"idempotency_key" varchar(100),
	"entry_type" "payment_entry_type" DEFAULT 'payment' NOT NULL,
	"payment_method" varchar(50) NOT NULL,
	"payment_provider" varchar(50) DEFAULT 'sslcommerz',
	"payment_account_id" integer,
	"purchase_purpose" "purchase_payment_purpose",
	"purchase_timing" "purchase_payment_timing",
	"reference_no" varchar(180),
	"bill_no" varchar(40),
	"related_payment_id" integer,
	"status" "payment_transaction_status" DEFAULT 'pending' NOT NULL,
	"amount" numeric(10, 2) NOT NULL,
	"refunded_amount" numeric(10, 2) DEFAULT '0' NOT NULL,
	"currency" varchar(3) DEFAULT 'BDT' NOT NULL,
	"sender_number" varchar(20),
	"receiver_number" varchar(20),
	"completed_at" timestamp,
	"verified_at" timestamp,
	"failed_at" timestamp,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "payment_transaction_id_unique" UNIQUE("transaction_id")
);
--> statement-breakpoint
CREATE TABLE "payment_allocation" (
	"id" serial PRIMARY KEY NOT NULL,
	"payment_id" integer NOT NULL,
	"invoice_id" integer NOT NULL,
	"amount" numeric(10, 2) NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "product" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(150) NOT NULL,
	"slug" varchar(150) NOT NULL,
	"description" text,
	"category_id" integer NOT NULL,
	"sub_category_id" integer,
	"brand_id" integer,
	"core_product_id" integer,
	"size" varchar(50) NOT NULL,
	"price" numeric(10, 2) NOT NULL,
	"reorder_level" integer DEFAULT 0 NOT NULL,
	"sku" varchar(100),
	"catalog_code" varchar(32),
	"supplier" text,
	"last_restocked_at" timestamp,
	"image" varchar(255) NOT NULL,
	"short_description" text,
	"video_url" varchar(500),
	"features" jsonb DEFAULT '[]'::jsonb,
	"in_stock" boolean DEFAULT true NOT NULL,
	"is_featured" boolean DEFAULT false NOT NULL,
	"is_returnable_pack" boolean DEFAULT false NOT NULL,
	"default_pack_deposit_amount" numeric(10, 2) DEFAULT '0',
	"allowed_pack_brands" jsonb DEFAULT '[]'::jsonb,
	"allowed_pack_sizes" jsonb DEFAULT '[]'::jsonb,
	"return_policy_enabled" boolean DEFAULT true NOT NULL,
	"tracking_type" "tracking_type" DEFAULT 'none' NOT NULL,
	"expiry_enabled" boolean DEFAULT false NOT NULL,
	"expiry_alert_days" integer DEFAULT 10 NOT NULL,
	"damage_control_enabled" boolean DEFAULT false NOT NULL,
	"stock_tracking_enabled" boolean DEFAULT true NOT NULL,
	"minimum_order_enabled" boolean DEFAULT true NOT NULL,
	"minimum_order_qty" numeric(12, 2) DEFAULT '1' NOT NULL,
	"conversion_enabled" boolean DEFAULT false NOT NULL,
	"inventory_loose_unit_enabled" boolean DEFAULT false NOT NULL,
	"inventory_loose_unit" varchar(20) DEFAULT 'kg' NOT NULL,
	"inventory_unit" varchar(20),
	"conversion_rule" varchar(60),
	"variant_attr_1" varchar(50),
	"variant_attr_2" varchar(50),
	"delivery_cost_method" varchar(30),
	"delivery_cost_unit" varchar(20),
	"default_delivery_cost" numeric(10, 2),
	"visibility" "product_visibility" DEFAULT 'public' NOT NULL,
	"scheduled_at" timestamp,
	"status" "product_status" DEFAULT 'active' NOT NULL,
	"created_by_warehouse_id" text,
	"creator_source" "product_creator_source" DEFAULT 'unknown' NOT NULL,
	"created_by_id" text,
	"derived_from_product_id" integer,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "product_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "product_brand" (
	"id" serial PRIMARY KEY NOT NULL,
	"product_id" integer NOT NULL,
	"brand_id" integer NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "product_image" (
	"id" serial PRIMARY KEY NOT NULL,
	"product_id" integer NOT NULL,
	"image_url" varchar(255) NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "product_variant_price" (
	"id" serial PRIMARY KEY NOT NULL,
	"product_id" integer NOT NULL,
	"variant_option_id" integer NOT NULL,
	"brand_id" integer,
	"consumer_price" numeric(10, 2) DEFAULT '0' NOT NULL,
	"sale_type_prices" jsonb,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "product_identity_request" (
	"id" serial PRIMARY KEY NOT NULL,
	"requested_by" text NOT NULL,
	"type_name" varchar(100),
	"category_name" varchar(100),
	"sub_category_name" varchar(100),
	"product_name" varchar(200) NOT NULL,
	"description" text,
	"reference_image" varchar(500),
	"status" "product_request_status" DEFAULT 'pending' NOT NULL,
	"admin_note" text,
	"reviewed_by" text,
	"reviewed_at" timestamp,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "product_pack_rule" (
	"id" serial PRIMARY KEY NOT NULL,
	"product_id" integer NOT NULL,
	"owner_type" text NOT NULL,
	"owner_id" text NOT NULL,
	"is_empty_pack_returnable" boolean DEFAULT true NOT NULL,
	"empty_pack_value" numeric(10, 2) DEFAULT '0',
	"is_active" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "product_type" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(100) NOT NULL,
	"slug" varchar(100) NOT NULL,
	"description" text,
	"image" varchar(255),
	"inventory_behaviour" "inventory_behaviour" DEFAULT 'fixed_pack' NOT NULL,
	"fulfillment_family" "product_type_family" DEFAULT 'generic' NOT NULL,
	"sku_code" varchar(2),
	"is_active" boolean DEFAULT true NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "product_type_slug_unique" UNIQUE("slug"),
	CONSTRAINT "product_type_sku_code_unique" UNIQUE("sku_code")
);
--> statement-breakpoint
CREATE TABLE "product_type_rule_setting" (
	"id" serial PRIMARY KEY NOT NULL,
	"product_type_id" integer NOT NULL,
	"tracking_types" jsonb DEFAULT '["none","batch"]'::jsonb NOT NULL,
	"tracking_available" boolean DEFAULT true NOT NULL,
	"default_tracking_type" "tracking_type" DEFAULT 'none' NOT NULL,
	"return_policy_available" boolean DEFAULT true NOT NULL,
	"return_policy_default" boolean DEFAULT true NOT NULL,
	"expiry_available" boolean DEFAULT true NOT NULL,
	"expiry_default" boolean DEFAULT false NOT NULL,
	"damage_available" boolean DEFAULT true NOT NULL,
	"damage_default" boolean DEFAULT true NOT NULL,
	"stock_tracking_available" boolean DEFAULT true NOT NULL,
	"stock_tracking_default" boolean DEFAULT true NOT NULL,
	"minimum_order_available" boolean DEFAULT true NOT NULL,
	"minimum_order_default" boolean DEFAULT true NOT NULL,
	"minimum_order_qty_default" numeric(12, 2) DEFAULT '1' NOT NULL,
	"conversion_available" boolean DEFAULT true NOT NULL,
	"conversion_default" boolean DEFAULT false NOT NULL,
	"inventory_loose_unit_available" boolean DEFAULT false NOT NULL,
	"inventory_loose_unit_default" boolean DEFAULT false NOT NULL,
	"inventory_loose_unit_options" jsonb DEFAULT '["kg"]'::jsonb NOT NULL,
	"default_inventory_loose_unit" varchar(20) DEFAULT 'kg' NOT NULL,
	"returnable_pack_available" boolean DEFAULT true NOT NULL,
	"returnable_pack_default" boolean DEFAULT false NOT NULL,
	"default_pack_deposit_amount" numeric(10, 2) DEFAULT '0',
	"variant_attributes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"inventory_units" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"loose_units" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"minimum_order_basis" jsonb DEFAULT '["unit"]'::jsonb NOT NULL,
	"delivery_charge_basis" varchar(20) DEFAULT 'inventory' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "product_type_rule_setting_product_type_id_unique" UNIQUE("product_type_id")
);
--> statement-breakpoint
CREATE TABLE "product_variant" (
	"id" serial PRIMARY KEY NOT NULL,
	"product_id" integer NOT NULL,
	"sku" varchar(100),
	"unit_label" varchar(50) NOT NULL,
	"quantity_selector_label" varchar(100),
	"packaging_type" varchar(20) NOT NULL,
	"weight_kg" numeric(10, 2) NOT NULL,
	"piece_weight_kg" numeric(10, 2),
	"pieces_per_unit" integer,
	"pricing_type" varchar(20) DEFAULT 'per_unit' NOT NULL,
	"price" numeric(10, 2) NOT NULL,
	"price_tiers" jsonb DEFAULT '[]'::jsonb,
	"order_min" numeric(12, 2) DEFAULT '1' NOT NULL,
	"order_max" numeric(12, 2),
	"order_increment" numeric(12, 2) DEFAULT '1' NOT NULL,
	"order_unit" varchar(20) DEFAULT 'piece' NOT NULL,
	"quantity_selector_options" jsonb DEFAULT '[]'::jsonb,
	"stock_quantity" integer DEFAULT 0 NOT NULL,
	"reorder_level" integer DEFAULT 0 NOT NULL,
	"origin" varchar(100),
	"shelf_life" varchar(50),
	"packaging_note" text,
	"care" varchar(100),
	"note" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"brand_id" integer,
	"color" varchar(50),
	"size" varchar(50),
	"variant_type" "variant_type",
	"pack_type" "pack_type",
	"pack_weight_kg" numeric(10, 2),
	"inner_pack_size_kg" numeric(10, 2),
	"pack_count_inside" integer,
	"sell_unit" varchar(50),
	"order_type" "variant_order_type",
	"visibility_role" "visibility_role" DEFAULT 'all',
	"stock_source" varchar(20),
	"delivery_type" varchar(50),
	"delivery_rule_id" integer,
	"linked_retail_variant_id" integer,
	"conversion_ratio" numeric(10, 2),
	"conversion_loss_percent" numeric(5, 2) DEFAULT '0',
	"is_open_order_allowed" boolean DEFAULT false,
	"negotiation_timeout_sec" integer DEFAULT 100,
	"is_pack_return_required" boolean DEFAULT false,
	"pack_deposit_amount" numeric(10, 2) DEFAULT '0',
	"exchange_enabled" boolean DEFAULT false NOT NULL,
	"exchange_credit_amount" numeric(10, 2) DEFAULT '0' NOT NULL,
	"min_margin_percent" numeric(5, 2),
	"min_margin_amount" numeric(10, 2),
	"is_active" boolean DEFAULT true NOT NULL,
	"source_variant_price_id" integer,
	"source_variant_option_id" integer,
	"catalog_variant_id" integer,
	"preferred_local_sku" varchar(32),
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "purchase" (
	"id" serial PRIMARY KEY NOT NULL,
	"purchase_number" text NOT NULL,
	"supplier_id" integer NOT NULL,
	"warehouse_id" text NOT NULL,
	"owner_type" "inventory_owner_type" DEFAULT 'warehouse' NOT NULL,
	"supplier_invoice_no" varchar(100),
	"location_reference" varchar(200),
	"purchase_date" date,
	"subtotal" numeric(12, 2) DEFAULT '0' NOT NULL,
	"discount" numeric(12, 2) DEFAULT '0' NOT NULL,
	"vat_amount" numeric(12, 2) DEFAULT '0' NOT NULL,
	"total" numeric(12, 2) DEFAULT '0' NOT NULL,
	"paid_amount" numeric(12, 2) DEFAULT '0' NOT NULL,
	"due_amount" numeric(12, 2) DEFAULT '0' NOT NULL,
	"transport_cost" numeric(10, 2) DEFAULT '0' NOT NULL,
	"payment_type" "purchase_payment_type" DEFAULT 'cash' NOT NULL,
	"payment_status" "purchase_payment_status" DEFAULT 'unpaid' NOT NULL,
	"payment_method" varchar(50),
	"payment_account_id" integer,
	"entry_mode" "purchase_entry_mode" DEFAULT 'new' NOT NULL,
	"verification_status" "purchase_verification_status" DEFAULT 'pending' NOT NULL,
	"verification_message" text,
	"idempotency_key" varchar(120),
	"attachment_url" text,
	"attachment_name" varchar(255),
	"status" "purchase_status" DEFAULT 'draft' NOT NULL,
	"note" text,
	"accepted_at" timestamp,
	"received_at" timestamp,
	"cancelled_at" timestamp,
	"created_by_id" text,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "purchase_purchase_number_unique" UNIQUE("purchase_number")
);
--> statement-breakpoint
CREATE TABLE "purchase_item" (
	"id" serial PRIMARY KEY NOT NULL,
	"purchase_id" integer NOT NULL,
	"variant_id" integer,
	"product_name" text NOT NULL,
	"sku" varchar(100),
	"brand_name" varchar(180),
	"size_label" varchar(100),
	"quantity_unit" varchar(30) DEFAULT 'unit' NOT NULL,
	"quantity" numeric(12, 2) NOT NULL,
	"unit_cost" numeric(10, 2) NOT NULL,
	"total_cost" numeric(12, 2) NOT NULL,
	"received_qty" numeric(12, 2) DEFAULT '0' NOT NULL,
	"batch_no" varchar(100),
	"manufactured_code" varchar(100),
	"expiry_date" date,
	"manufacture_date" date,
	"return_pack_qty" numeric(12, 2) DEFAULT '0' NOT NULL,
	"exchange_qty" numeric(12, 2) DEFAULT '0' NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "purchase_event" (
	"id" serial PRIMARY KEY NOT NULL,
	"owner_id" text NOT NULL,
	"source_type" "purchase_event_source" NOT NULL,
	"order_id" integer,
	"purchase_id" integer,
	"category" "purchase_event_category" NOT NULL,
	"event_type" "purchase_event_type" NOT NULL,
	"from_state" varchar(50),
	"to_state" varchar(50),
	"amount" numeric(14, 2),
	"reference" varchar(180),
	"description" text,
	"metadata" jsonb,
	"actor_id" text,
	"idempotency_key" varchar(180) NOT NULL,
	"occurred_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "retailer_offer" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" varchar(40) NOT NULL,
	"shop_id" text NOT NULL,
	"template_id" integer NOT NULL,
	"template_snapshot" jsonb NOT NULL,
	"name" varchar(255) NOT NULL,
	"offer_type" varchar(30) NOT NULL,
	"apply_to" varchar(30) NOT NULL,
	"product_id" integer,
	"variant_id" integer,
	"product_name" varchar(255),
	"variant_name" varchar(255),
	"category_id" integer,
	"category_name" varchar(255),
	"discount_type" varchar(30) NOT NULL,
	"discount_value" numeric(12, 2),
	"minimum_quantity" numeric(12, 2) DEFAULT '1' NOT NULL,
	"minimum_order_amount" numeric(12, 2) DEFAULT '0' NOT NULL,
	"maximum_limit" integer,
	"start_date" timestamp NOT NULL,
	"end_date" timestamp NOT NULL,
	"all_day" boolean DEFAULT true NOT NULL,
	"start_time" varchar(5),
	"end_time" varchar(5),
	"target_type" varchar(30) DEFAULT 'all_customers' NOT NULL,
	"target_customer_keys" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"target_area_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" varchar(20) DEFAULT 'draft' NOT NULL,
	"paused_at" timestamp,
	"deactivated_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "retailer_offer_valid_dates" CHECK ("retailer_offer"."end_date" > "retailer_offer"."start_date")
);
--> statement-breakpoint
CREATE TABLE "retailer_offer_application" (
	"id" serial PRIMARY KEY NOT NULL,
	"retailer_offer_id" integer NOT NULL,
	"shop_id" text NOT NULL,
	"pos_sale_id" integer,
	"order_id" integer,
	"customer_key" varchar(255),
	"discount_amount" numeric(12, 2) DEFAULT '0' NOT NULL,
	"sales_amount" numeric(12, 2) DEFAULT '0' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "retailer_offer_application_one_transaction" CHECK (num_nonnulls("retailer_offer_application"."pos_sale_id", "retailer_offer_application"."order_id") = 1)
);
--> statement-breakpoint
CREATE TABLE "product_review" (
	"id" serial PRIMARY KEY NOT NULL,
	"product_id" integer NOT NULL,
	"user_id" text NOT NULL,
	"rating" integer NOT NULL,
	"title" varchar(100),
	"comment" text NOT NULL,
	"is_verified_purchase" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reward" (
	"id" serial PRIMARY KEY NOT NULL,
	"reward_code" varchar(20) NOT NULL,
	"user_id" text NOT NULL,
	"invite_id" integer,
	"source" varchar(30) DEFAULT 'referral_invite' NOT NULL,
	"amount" integer NOT NULL,
	"reward_type" varchar(30) DEFAULT 'cash_bonus' NOT NULL,
	"status" varchar(20) DEFAULT 'pending' NOT NULL,
	"fraud_check" varchar(20) DEFAULT 'passed' NOT NULL,
	"fraud_reason" text,
	"approved_by" text,
	"paid_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "reward_reward_code_unique" UNIQUE("reward_code")
);
--> statement-breakpoint
CREATE TABLE "sales_model" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(150) NOT NULL,
	"slug" varchar(150) NOT NULL,
	"description" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "sales_model_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "sales_model_product" (
	"id" serial PRIMARY KEY NOT NULL,
	"sales_model_id" integer NOT NULL,
	"product_id" integer NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shop_model_assignment" (
	"id" serial PRIMARY KEY NOT NULL,
	"shop_owner_id" text NOT NULL,
	"sales_model_id" integer NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "salesman_area_assignment" (
	"id" serial PRIMARY KEY NOT NULL,
	"warehouse_id" text NOT NULL,
	"salesman_id" text NOT NULL,
	"area_id" integer NOT NULL,
	"assigned_at" timestamp DEFAULT now() NOT NULL,
	"assigned_by" text,
	CONSTRAINT "salesman_area_assignment_salesman_unique" UNIQUE("salesman_id")
);
--> statement-breakpoint
CREATE TABLE "seller_application" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"application_number" text,
	"shop_name" text NOT NULL,
	"owner_name" text NOT NULL,
	"phone_number" text NOT NULL,
	"business_type" text NOT NULL,
	"shop_address" text NOT NULL,
	"trade_license_number" text,
	"profile_photo_url" text,
	"email" text,
	"date_of_birth" text,
	"gender" text,
	"personal_address" text,
	"personal_latitude" text,
	"personal_longitude" text,
	"personal_area" text,
	"personal_district" text,
	"personal_division" text,
	"personal_post_code" text,
	"business_nature" text,
	"product_type_id" integer,
	"business_category" text,
	"years_in_business" text,
	"monthly_revenue" text,
	"bin_number" text,
	"tin_number" text,
	"latitude" text,
	"longitude" text,
	"area" text,
	"thana" text,
	"district" text,
	"division" text,
	"post_code" text,
	"selected_plan" text,
	"documents" json DEFAULT '[]'::json,
	"document_urls" json,
	"bank_name" text,
	"bank_account_name" text,
	"bank_account_number" text,
	"referral_id" text,
	"referral_name" text,
	"referral_phone" text,
	"facebook_url" text,
	"whatsapp_number" text,
	"messenger_url" text,
	"telegram_url" text,
	"instagram_url" text,
	"website_url" text,
	"tiktok_url" text,
	"twitter_url" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"admin_notes" text,
	"reviewed_by" text,
	"reviewed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shop_category_assignment" (
	"id" serial PRIMARY KEY NOT NULL,
	"shop_id" text NOT NULL,
	"category_id" integer NOT NULL,
	"subcategory_id" integer,
	"assigned_by" text NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shop_follower" (
	"consumer_id" text NOT NULL,
	"shop_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "shop_follower_consumer_shop_pk" PRIMARY KEY("consumer_id","shop_id")
);
--> statement-breakpoint
CREATE TABLE "warehouse_follower" (
	"follower_id" text NOT NULL,
	"follower_type" varchar(20) NOT NULL,
	"warehouse_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "warehouse_follower_pk" PRIMARY KEY("follower_id","warehouse_id"),
	CONSTRAINT "warehouse_follower_not_self" CHECK ("warehouse_follower"."follower_id" <> "warehouse_follower"."warehouse_id")
);
--> statement-breakpoint
CREATE TABLE "shop_permission_audit" (
	"id" serial PRIMARY KEY NOT NULL,
	"shop_id" text NOT NULL,
	"role_id" integer,
	"changed_by_user_id" text,
	"event" text NOT NULL,
	"subject_user_id" text,
	"before" jsonb,
	"after" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shop_role" (
	"id" serial PRIMARY KEY NOT NULL,
	"shop_id" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"is_system" boolean DEFAULT false NOT NULL,
	"legacy_function" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shop_role_permission" (
	"role_id" integer NOT NULL,
	"resource" text NOT NULL,
	"actions" text[] NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "shop_role_permission_role_id_resource_pk" PRIMARY KEY("role_id","resource")
);
--> statement-breakpoint
CREATE TABLE "shop_user_role" (
	"user_id" text PRIMARY KEY NOT NULL,
	"shop_id" text NOT NULL,
	"role_id" integer NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shop_warehouse_connection" (
	"id" serial PRIMARY KEY NOT NULL,
	"shop_id" text NOT NULL,
	"warehouse_id" text NOT NULL,
	"status" "shop_warehouse_status" DEFAULT 'pending' NOT NULL,
	"connected_at" timestamp DEFAULT now(),
	"last_ordered_at" timestamp,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stock_adjustment" (
	"id" serial PRIMARY KEY NOT NULL,
	"adjustment_no" varchar(20) NOT NULL,
	"warehouse_id" text NOT NULL,
	"adjustment_type" "adjustment_type" NOT NULL,
	"reason" "adjustment_reason" NOT NULL,
	"reference_note" text,
	"adjustment_date" date NOT NULL,
	"status" "adjustment_status" DEFAULT 'draft' NOT NULL,
	"total_items" integer DEFAULT 0 NOT NULL,
	"total_qty_change" numeric(12, 2) DEFAULT '0' NOT NULL,
	"created_by_id" text,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "stock_adjustment_adjustment_no_unique" UNIQUE("adjustment_no")
);
--> statement-breakpoint
CREATE TABLE "stock_adjustment_item" (
	"id" serial PRIMARY KEY NOT NULL,
	"adjustment_id" integer NOT NULL,
	"variant_id" integer NOT NULL,
	"current_qty" numeric(12, 2) DEFAULT '0' NOT NULL,
	"adjust_qty" numeric(12, 2) NOT NULL,
	"quantity_unit" varchar(20),
	"after_qty" numeric(12, 2) DEFAULT '0' NOT NULL,
	"note" text
);
--> statement-breakpoint
CREATE TABLE "stock_entry" (
	"id" serial PRIMARY KEY NOT NULL,
	"warehouse_id" text NOT NULL,
	"receipt_id" integer,
	"variant_id" integer NOT NULL,
	"entry_type" "stock_entry_type" NOT NULL,
	"quantity" numeric(12, 2) NOT NULL,
	"quantity_unit" varchar(20) NOT NULL,
	"converted_qty_kg" numeric(12, 2),
	"converted_qty_packs" numeric(12, 2),
	"inventory_delta" numeric(12, 2) DEFAULT '0' NOT NULL,
	"inventory_unit" varchar(20) DEFAULT 'unit' NOT NULL,
	"supplier_id" integer,
	"cost_type" "stock_entry_cost_type" NOT NULL,
	"purchase_price" numeric(10, 2) NOT NULL,
	"total_cost" numeric(12, 2) NOT NULL,
	"reference" varchar(150),
	"batch_no" varchar(100),
	"manufactured_code" varchar(100),
	"expiry_date" date,
	"manufacture_date" date,
	"storage_area_id" integer,
	"shelf_rack" varchar(100),
	"note" text,
	"carton_count" integer,
	"carton_config_id" integer,
	"converted_qty_cartons" numeric(12, 2),
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stock_receipt" (
	"id" serial PRIMARY KEY NOT NULL,
	"receipt_no" varchar(32) DEFAULT 'GRN-' || to_char(current_date, 'YYYY') || '-' || lpad(nextval('stock_receipt_number_seq')::text, 6, '0') NOT NULL,
	"warehouse_id" text NOT NULL,
	"idempotency_key" varchar(100) NOT NULL,
	"supplier_id" integer,
	"receipt_date" date NOT NULL,
	"payment_method" "stock_receipt_payment_method" NOT NULL,
	"reference" varchar(150),
	"storage_area_id" integer,
	"shelf_rack" varchar(100),
	"note" text,
	"line_count" integer DEFAULT 0 NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "store_item_request" (
	"id" serial PRIMARY KEY NOT NULL,
	"shop_id" text NOT NULL,
	"customer_id" text NOT NULL,
	"item_name" text NOT NULL,
	"brand" text,
	"quantity" integer NOT NULL,
	"description" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"response" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "store_item_request_quantity_check" CHECK ("store_item_request"."quantity" > 0),
	CONSTRAINT "store_item_request_status_check" CHECK ("store_item_request"."status" IN ('pending', 'available', 'unavailable'))
);
--> statement-breakpoint
CREATE TABLE "supplier" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(150) NOT NULL,
	"company" varchar(200),
	"contact_person" varchar(150),
	"phone" varchar(20),
	"email" varchar(150),
	"address" text,
	"notes" text,
	"category_id" integer,
	"added_by" text NOT NULL,
	"credit_limit" numeric(12, 2) DEFAULT '0' NOT NULL,
	"current_payable" numeric(12, 2) DEFAULT '0' NOT NULL,
	"return_pack_agreement" boolean DEFAULT false NOT NULL,
	"qr_data" jsonb,
	"status" "supplier_status" DEFAULT 'active' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "support_ticket" (
	"id" serial PRIMARY KEY NOT NULL,
	"ticket_number" text NOT NULL,
	"customer_id" text NOT NULL,
	"subject" text NOT NULL,
	"message" text NOT NULL,
	"status" "ticket_status" DEFAULT 'open' NOT NULL,
	"priority" "ticket_priority" DEFAULT 'medium' NOT NULL,
	"category" "ticket_category" DEFAULT 'other' NOT NULL,
	"user_type" text DEFAULT 'customer' NOT NULL,
	"assigned_to_id" text,
	"current_level" varchar(10) DEFAULT 'level_1' NOT NULL,
	"escalation_deadline" timestamp,
	"auto_escalated" boolean DEFAULT false,
	"escalated_at" timestamp,
	"escalated_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"resolved_at" timestamp,
	"closed_at" timestamp,
	CONSTRAINT "support_ticket_ticket_number_unique" UNIQUE("ticket_number")
);
--> statement-breakpoint
CREATE TABLE "support_ticket_attachment" (
	"id" serial PRIMARY KEY NOT NULL,
	"ticket_id" integer NOT NULL,
	"url" text NOT NULL,
	"file_name" text NOT NULL,
	"file_type" text,
	"uploaded_by" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "support_ticket_note" (
	"id" serial PRIMARY KEY NOT NULL,
	"ticket_id" integer NOT NULL,
	"user_id" text NOT NULL,
	"note" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "support_ticket_reply" (
	"id" serial PRIMARY KEY NOT NULL,
	"ticket_id" integer NOT NULL,
	"user_id" text NOT NULL,
	"message" text NOT NULL,
	"is_staff_reply" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tolet_booking_request" (
	"id" text PRIMARY KEY NOT NULL,
	"public_number" integer GENERATED ALWAYS AS IDENTITY (sequence name "tolet_booking_request_public_number_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 200001 CACHE 1),
	"listing_id" text NOT NULL,
	"requester_user_id" text NOT NULL,
	"contact_name" varchar(150) NOT NULL,
	"contact_phone" varchar(30) NOT NULL,
	"desired_move_in_date" date NOT NULL,
	"message" text,
	"idempotency_key" varchar(36) NOT NULL,
	"offer_snapshot" jsonb NOT NULL,
	"listing_updated_at_at_request" timestamp NOT NULL,
	"status" "tolet_booking_request_status" DEFAULT 'pending' NOT NULL,
	"response_note" text,
	"responded_at" timestamp,
	"cancelled_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "tolet_booking_request_state_timestamps_valid" CHECK ((
				("tolet_booking_request"."status" = 'pending' AND "tolet_booking_request"."responded_at" IS NULL AND "tolet_booking_request"."cancelled_at" IS NULL)
				OR ("tolet_booking_request"."status" IN ('accepted', 'rejected') AND "tolet_booking_request"."responded_at" IS NOT NULL AND "tolet_booking_request"."cancelled_at" IS NULL)
				OR ("tolet_booking_request"."status" = 'cancelled' AND "tolet_booking_request"."responded_at" IS NULL AND "tolet_booking_request"."cancelled_at" IS NOT NULL)
			))
);
--> statement-breakpoint
CREATE TABLE "tolet_listing" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" varchar(255) NOT NULL,
	"description" text,
	"location" varchar(255) NOT NULL,
	"rent" numeric(12, 2) DEFAULT '0' NOT NULL,
	"area" varchar(100),
	"bedrooms" integer,
	"bathrooms" integer,
	"contact_info" varchar(255) NOT NULL,
	"image_url" varchar(1024),
	"active" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tolet_property" (
	"id" text PRIMARY KEY NOT NULL,
	"public_number" integer GENERATED ALWAYS AS IDENTITY (sequence name "tolet_property_public_number_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 100001 CACHE 1),
	"owner_user_id" text NOT NULL,
	"qr_token" text NOT NULL,
	"name" varchar(200) NOT NULL,
	"cover_image_url" text NOT NULL,
	"owner_name" varchar(150) NOT NULL,
	"mobile_number" varchar(30) NOT NULL,
	"email" varchar(320),
	"property_type" varchar(50) NOT NULL,
	"division" varchar(100) NOT NULL,
	"district" varchar(100) NOT NULL,
	"area" varchar(150) NOT NULL,
	"upazila" varchar(150),
	"full_address" text NOT NULL,
	"nearby_landmark" text,
	"latitude" text,
	"longitude" text,
	"building_type" varchar(50) NOT NULL,
	"total_floors" integer NOT NULL,
	"declared_total_units" integer NOT NULL,
	"has_parking" boolean DEFAULT false NOT NULL,
	"has_lift" boolean DEFAULT false NOT NULL,
	"has_security_guard" boolean DEFAULT false NOT NULL,
	"has_cctv" boolean DEFAULT false NOT NULL,
	"has_generator" boolean DEFAULT false NOT NULL,
	"has_water_supply" boolean DEFAULT false NOT NULL,
	"has_gas_connection" boolean DEFAULT false NOT NULL,
	"has_electricity" boolean DEFAULT false NOT NULL,
	"description" text,
	"front_image_url" text NOT NULL,
	"building_image_url" text,
	"video_url" text,
	"phone_verified_at" timestamp NOT NULL,
	"information_confirmed_at" timestamp NOT NULL,
	"terms_accepted_at" timestamp NOT NULL,
	"property_policy_accepted_at" timestamp NOT NULL,
	"status" "tolet_property_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tolet_unit" (
	"id" text PRIMARY KEY NOT NULL,
	"public_number" integer GENERATED ALWAYS AS IDENTITY (sequence name "tolet_unit_public_number_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 100001 CACHE 1),
	"property_id" text NOT NULL,
	"name" varchar(100) NOT NULL,
	"unit_type" varchar(50) NOT NULL,
	"address_override" jsonb,
	"status" "tolet_unit_status" DEFAULT 'vacant' NOT NULL,
	"floor_number" integer NOT NULL,
	"size_sq_ft" integer NOT NULL,
	"bedrooms" integer DEFAULT 0 NOT NULL,
	"bathrooms" integer DEFAULT 0 NOT NULL,
	"balconies" integer DEFAULT 0 NOT NULL,
	"has_drawing_room" boolean DEFAULT false NOT NULL,
	"has_dining_space" boolean DEFAULT false NOT NULL,
	"has_kitchen" boolean DEFAULT false NOT NULL,
	"is_furnished" boolean DEFAULT false NOT NULL,
	"description" text,
	"image_urls" text[] DEFAULT '{}' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tolet_unit_listing" (
	"id" text PRIMARY KEY NOT NULL,
	"public_number" integer GENERATED ALWAYS AS IDENTITY (sequence name "tolet_unit_listing_public_number_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 100001 CACHE 1),
	"unit_id" text NOT NULL,
	"title" varchar(200) NOT NULL,
	"description" text,
	"monthly_rent" numeric(12, 2) NOT NULL,
	"monthly_rent_visible" boolean DEFAULT true NOT NULL,
	"advance_amount" numeric(12, 2) DEFAULT '0' NOT NULL,
	"advance_amount_visible" boolean DEFAULT true NOT NULL,
	"security_deposit" numeric(12, 2) DEFAULT '0' NOT NULL,
	"security_deposit_visible" boolean DEFAULT true NOT NULL,
	"service_charge" numeric(12, 2) DEFAULT '0' NOT NULL,
	"service_charge_visible" boolean DEFAULT true NOT NULL,
	"service_charge_included" boolean DEFAULT false NOT NULL,
	"parking_charge" numeric(12, 2) DEFAULT '0' NOT NULL,
	"parking_charge_visible" boolean DEFAULT true NOT NULL,
	"parking_charge_included" boolean DEFAULT false NOT NULL,
	"utility_charge" numeric(12, 2) DEFAULT '0' NOT NULL,
	"utility_charge_visible" boolean DEFAULT true NOT NULL,
	"utility_charge_included" boolean DEFAULT false NOT NULL,
	"available_from" date NOT NULL,
	"preferred_tenant" "tolet_preferred_tenant" DEFAULT 'any' NOT NULL,
	"has_internet" boolean DEFAULT false NOT NULL,
	"facility_inclusions" jsonb,
	"other_facilities" text,
	"image_urls" text[] DEFAULT '{}' NOT NULL,
	"video_url" text,
	"tour_url" text,
	"visibility" "tolet_unit_listing_visibility" DEFAULT 'public' NOT NULL,
	"status" "tolet_unit_listing_status" DEFAULT 'draft' NOT NULL,
	"view_count" integer DEFAULT 0 NOT NULL,
	"published_at" timestamp,
	"paused_at" timestamp,
	"closed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "tolet_unit_listing_monthly_rent_nonnegative" CHECK ("tolet_unit_listing"."monthly_rent" >= 0),
	CONSTRAINT "tolet_unit_listing_advance_amount_nonnegative" CHECK ("tolet_unit_listing"."advance_amount" >= 0),
	CONSTRAINT "tolet_unit_listing_security_deposit_nonnegative" CHECK ("tolet_unit_listing"."security_deposit" >= 0),
	CONSTRAINT "tolet_unit_listing_service_charge_nonnegative" CHECK ("tolet_unit_listing"."service_charge" >= 0),
	CONSTRAINT "tolet_unit_listing_parking_charge_nonnegative" CHECK ("tolet_unit_listing"."parking_charge" >= 0),
	CONSTRAINT "tolet_unit_listing_utility_charge_nonnegative" CHECK ("tolet_unit_listing"."utility_charge" >= 0),
	CONSTRAINT "tolet_unit_listing_view_count_nonnegative" CHECK ("tolet_unit_listing"."view_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "tolet_alert_notification" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"listing_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"read_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "tolet_rent_payment" (
	"id" text PRIMARY KEY NOT NULL,
	"contract_id" text NOT NULL,
	"cycle_month" date NOT NULL,
	"due_date" date NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"reference_name" varchar(150),
	"status" "tolet_rent_payment_status" DEFAULT 'pending' NOT NULL,
	"verified_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "tolet_rent_payment_amount_nonnegative" CHECK ("tolet_rent_payment"."amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "tolet_rental_alert" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"source_contract_id" text,
	"preferred_category" varchar(50) NOT NULL,
	"preferred_location" varchar(200) NOT NULL,
	"minimum_size_sq_ft" integer DEFAULT 0 NOT NULL,
	"minimum_bedrooms" integer DEFAULT 0 NOT NULL,
	"minimum_bathrooms" integer DEFAULT 0 NOT NULL,
	"minimum_balconies" integer DEFAULT 0 NOT NULL,
	"balcony_preference" varchar(20) DEFAULT 'optional' NOT NULL,
	"preferred_floor" varchar(30) DEFAULT 'any' NOT NULL,
	"status" "tolet_rental_alert_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "tolet_rental_alert_sizes_nonnegative" CHECK ("tolet_rental_alert"."minimum_size_sq_ft" >= 0 AND "tolet_rental_alert"."minimum_bedrooms" >= 0 AND "tolet_rental_alert"."minimum_bathrooms" >= 0 AND "tolet_rental_alert"."minimum_balconies" >= 0)
);
--> statement-breakpoint
CREATE TABLE "tolet_rental_comment" (
	"id" text PRIMARY KEY NOT NULL,
	"contract_id" text NOT NULL,
	"author_user_id" text NOT NULL,
	"body" text NOT NULL,
	"rating" integer,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "tolet_rental_comment_rating_valid" CHECK ("tolet_rental_comment"."rating" IS NULL OR "tolet_rental_comment"."rating" BETWEEN 1 AND 5)
);
--> statement-breakpoint
CREATE TABLE "tolet_rental_contract" (
	"id" text PRIMARY KEY NOT NULL,
	"public_number" integer GENERATED ALWAYS AS IDENTITY (sequence name "tolet_rental_contract_public_number_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 300001 CACHE 1),
	"booking_request_id" text NOT NULL,
	"property_id" text NOT NULL,
	"unit_id" text NOT NULL,
	"owner_user_id" text NOT NULL,
	"tenant_user_id" text NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date,
	"rent_due_day" integer DEFAULT 1 NOT NULL,
	"contract_type" varchar(30) DEFAULT 'monthly_rental' NOT NULL,
	"payment_type" varchar(40),
	"payment_amount" numeric(12, 2),
	"note" text,
	"agreement_file_url" text,
	"monthly_rent" numeric(12, 2) NOT NULL,
	"advance_amount" numeric(12, 2) DEFAULT '0' NOT NULL,
	"security_deposit" numeric(12, 2) DEFAULT '0' NOT NULL,
	"service_charge" numeric(12, 2) DEFAULT '0' NOT NULL,
	"parking_charge" numeric(12, 2) DEFAULT '0' NOT NULL,
	"utility_charge" numeric(12, 2) DEFAULT '0' NOT NULL,
	"status" "tolet_rental_contract_status" DEFAULT 'active' NOT NULL,
	"activated_at" timestamp DEFAULT now() NOT NULL,
	"leave_requested_at" timestamp,
	"access_ends_at" timestamp,
	"completed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "tolet_rental_contract_date_order" CHECK ("tolet_rental_contract"."end_date" >= "tolet_rental_contract"."start_date"),
	CONSTRAINT "tolet_rental_contract_due_day_valid" CHECK ("tolet_rental_contract"."rent_due_day" BETWEEN 1 AND 28)
);
--> statement-breakpoint
CREATE TABLE "user_profile" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"business_name" text,
	"owner_name" text,
	"phone_number" text,
	"vat_number" text,
	"address" text,
	"facebook" text,
	"whatsapp" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "user_profile_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "variant_conversion_map" (
	"id" serial PRIMARY KEY NOT NULL,
	"from_variant_id" integer NOT NULL,
	"to_variant_id" integer NOT NULL,
	"conversion_ratio" numeric(10, 2) NOT NULL,
	"auto_convert" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "variant_attribute" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(50) NOT NULL,
	"options" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "variant_attribute_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "variant_option" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(100) NOT NULL,
	"unit" varchar(20) NOT NULL,
	"size" varchar(20),
	"variant_type" "variant_option_type" DEFAULT 'pack' NOT NULL,
	"definition_kind" varchar(20),
	"definition" jsonb,
	"display_alias" varchar(100),
	"canonical_signature" varchar(255),
	"needs_review" boolean DEFAULT false NOT NULL,
	"type_id" integer,
	"category_id" integer,
	"sku_code" varchar(2),
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"owner_type" varchar(20),
	"owner_id" text,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "wallet" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"balance" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "wallet_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "warehouse_application" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"application_number" text,
	"warehouse_name" text NOT NULL,
	"owner_name" text NOT NULL,
	"phone_number" text NOT NULL,
	"warehouse_address" text NOT NULL,
	"trade_license_number" text,
	"profile_photo_url" text,
	"email" text,
	"date_of_birth" text,
	"gender" text,
	"personal_address" text,
	"personal_latitude" text,
	"personal_longitude" text,
	"personal_area" text,
	"personal_district" text,
	"personal_division" text,
	"personal_post_code" text,
	"business_nature" text,
	"product_type_id" integer,
	"business_category" text,
	"years_in_business" text,
	"monthly_revenue" text,
	"bin_number" text,
	"tin_number" text,
	"latitude" text,
	"longitude" text,
	"area" text,
	"district" text,
	"division" text,
	"post_code" text,
	"selected_plan" text,
	"documents" json DEFAULT '[]'::json,
	"document_urls" json,
	"bank_name" text,
	"bank_account_name" text,
	"bank_account_number" text,
	"referral_id" text,
	"referral_name" text,
	"referral_phone" text,
	"facebook_url" text,
	"whatsapp_number" text,
	"instagram_url" text,
	"website_url" text,
	"tiktok_url" text,
	"twitter_url" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"admin_notes" text,
	"reviewed_by" text,
	"reviewed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "warehouse_category_assignment" (
	"id" serial PRIMARY KEY NOT NULL,
	"warehouse_id" text NOT NULL,
	"category_id" integer NOT NULL,
	"subcategory_id" integer,
	"assigned_by" text NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "warehouse_damage_entry" (
	"id" serial PRIMARY KEY NOT NULL,
	"entry_no" varchar(30) NOT NULL,
	"request_key" varchar(64) NOT NULL,
	"warehouse_id" text NOT NULL,
	"damage_type" "warehouse_damage_type" NOT NULL,
	"damage_mode" "warehouse_damage_mode" NOT NULL,
	"description" text,
	"proof_images" text[] DEFAULT '{}' NOT NULL,
	"draft_payload" jsonb,
	"total_loss_value" numeric(14, 2) DEFAULT '0' NOT NULL,
	"entry_date" date NOT NULL,
	"status" "warehouse_damage_status" DEFAULT 'posted' NOT NULL,
	"created_by_id" text,
	"created_by_name" text NOT NULL,
	"reversed_at" timestamp,
	"reversed_by_id" text,
	"reversal_reason" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "warehouse_damage_item" (
	"id" serial PRIMARY KEY NOT NULL,
	"damage_entry_id" integer NOT NULL,
	"inventory_id" integer NOT NULL,
	"variant_id" integer NOT NULL,
	"stock_entry_id" integer,
	"carton_id" integer,
	"quantity" numeric(12, 2) NOT NULL,
	"quantity_unit" varchar(30) NOT NULL,
	"carton_count" integer DEFAULT 0 NOT NULL,
	"source_total_weight_kg" numeric(12, 2),
	"unit_cost" numeric(14, 4) NOT NULL,
	"total_value" numeric(14, 2) NOT NULL,
	"costing_method" varchar(40) DEFAULT 'batch_acquisition_cost' NOT NULL,
	"currency" varchar(3) DEFAULT 'BDT' NOT NULL,
	"sku_snapshot" varchar(100),
	"product_name_snapshot" text NOT NULL,
	"brand_name_snapshot" text,
	"variant_label_snapshot" text NOT NULL,
	"source_label_snapshot" text,
	"note" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "warehouse_damage_movement" (
	"id" serial PRIMARY KEY NOT NULL,
	"damage_entry_id" integer NOT NULL,
	"damage_item_id" integer NOT NULL,
	"warehouse_id" text NOT NULL,
	"inventory_id" integer NOT NULL,
	"carton_id" integer,
	"movement_kind" varchar(20) NOT NULL,
	"quantity_delta" numeric(12, 2) NOT NULL,
	"quantity_unit" varchar(30) NOT NULL,
	"actor_id" text,
	"actor_name" text NOT NULL,
	"approved_by_id" text,
	"approved_at" timestamp DEFAULT now() NOT NULL,
	"reason" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "warehouse_due_collection" (
	"id" serial PRIMARY KEY NOT NULL,
	"warehouse_id" text NOT NULL,
	"invoice_id" integer NOT NULL,
	"payment_method" "warehouse_pos_payment_method" NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"transaction_ref" varchar(100),
	"note" text,
	"collected_at" timestamp DEFAULT now() NOT NULL,
	"collected_by_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "warehouse_pos_cart" (
	"id" serial PRIMARY KEY NOT NULL,
	"warehouse_id" text,
	"shop_id" text,
	"customer_id" integer,
	"held_ref" varchar(40) NOT NULL,
	"cart_data" jsonb NOT NULL,
	"subtotal" numeric(12, 2) DEFAULT '0' NOT NULL,
	"discount" numeric(12, 2) DEFAULT '0' NOT NULL,
	"tax" numeric(12, 2) DEFAULT '0' NOT NULL,
	"total" numeric(12, 2) DEFAULT '0' NOT NULL,
	"status" "warehouse_pos_cart_status" DEFAULT 'held' NOT NULL,
	"held_by_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "warehouse_pos_cart_held_ref_unique" UNIQUE("held_ref"),
	CONSTRAINT "warehouse_pos_cart_exactly_one_owner" CHECK (num_nonnulls("warehouse_pos_cart"."warehouse_id", "warehouse_pos_cart"."shop_id") = 1)
);
--> statement-breakpoint
CREATE TABLE "warehouse_pos_customer" (
	"id" serial PRIMARY KEY NOT NULL,
	"warehouse_id" text,
	"shop_id" text,
	"linked_user_id" text,
	"name" varchar(150) NOT NULL,
	"phone" varchar(30),
	"normalized_phone" varchar(30),
	"address" text,
	"customer_type" "warehouse_pos_customer_type" DEFAULT 'walk_in' NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_by_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "warehouse_pos_customer_exactly_one_owner" CHECK (num_nonnulls("warehouse_pos_customer"."warehouse_id", "warehouse_pos_customer"."shop_id") = 1)
);
--> statement-breakpoint
CREATE TABLE "warehouse_pos_payment" (
	"id" serial PRIMARY KEY NOT NULL,
	"sale_id" integer NOT NULL,
	"entry_type" "warehouse_pos_payment_entry_type" DEFAULT 'payment' NOT NULL,
	"idempotency_key" varchar(80),
	"reverses_payment_id" integer,
	"payment_account_id" integer,
	"payment_method" "warehouse_pos_payment_method" NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"tendered_amount" numeric(12, 2),
	"transaction_ref" varchar(100),
	"note" text,
	"paid_at" timestamp DEFAULT now() NOT NULL,
	"created_by_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "warehouse_pos_sale" (
	"id" serial PRIMARY KEY NOT NULL,
	"warehouse_id" text,
	"shop_id" text,
	"sale_type" "warehouse_pos_sale_type" DEFAULT 'retail' NOT NULL,
	"invoice_no" varchar(40) NOT NULL,
	"checkout_request_id" varchar(80),
	"customer_id" integer,
	"customer_name" varchar(150) NOT NULL,
	"customer_phone" varchar(30),
	"customer_address" text,
	"subtotal" numeric(12, 2) DEFAULT '0' NOT NULL,
	"discount" numeric(12, 2) DEFAULT '0' NOT NULL,
	"discount_mode" varchar(20),
	"discount_value" numeric(12, 2),
	"tax" numeric(12, 2) DEFAULT '0' NOT NULL,
	"tax_mode" varchar(20),
	"tax_value" numeric(12, 2),
	"total" numeric(12, 2) DEFAULT '0' NOT NULL,
	"paid" numeric(12, 2) DEFAULT '0' NOT NULL,
	"due" numeric(12, 2) DEFAULT '0' NOT NULL,
	"tendered_amount" numeric(12, 2),
	"change_amount" numeric(12, 2) DEFAULT '0' NOT NULL,
	"payment_method" "warehouse_pos_payment_method" NOT NULL,
	"payment_status" "warehouse_pos_payment_status" DEFAULT 'paid' NOT NULL,
	"delivery_method" varchar(80) DEFAULT 'Self Pickup' NOT NULL,
	"delivery_charge" numeric(12, 2) DEFAULT '0' NOT NULL,
	"responsible_person_id" text,
	"responsible_person_name" varchar(150),
	"sale_date" date DEFAULT CURRENT_DATE NOT NULL,
	"terms" text,
	"status" "warehouse_pos_sale_status" DEFAULT 'completed' NOT NULL,
	"note" text,
	"held_cart_id" integer,
	"sold_by_id" text,
	"void_reason" text,
	"voided_by_id" text,
	"voided_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "warehouse_pos_sale_invoice_no_unique" UNIQUE("invoice_no"),
	CONSTRAINT "warehouse_pos_sale_exactly_one_owner" CHECK (num_nonnulls("warehouse_pos_sale"."warehouse_id", "warehouse_pos_sale"."shop_id") = 1)
);
--> statement-breakpoint
CREATE TABLE "warehouse_pos_sale_item" (
	"id" serial PRIMARY KEY NOT NULL,
	"sale_id" integer NOT NULL,
	"variant_id" integer,
	"product_id" integer,
	"sku" varchar(100),
	"product_name" varchar(160) NOT NULL,
	"variant_label" varchar(200) NOT NULL,
	"quantity" numeric(12, 2) NOT NULL,
	"unit_label" varchar(50) NOT NULL,
	"unit_price" numeric(12, 2) NOT NULL,
	"line_total" numeric(12, 2) NOT NULL,
	"sale_mode" varchar(20) DEFAULT 'new' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "warehouse_storage_area" (
	"id" serial PRIMARY KEY NOT NULL,
	"warehouse_id" text NOT NULL,
	"name" varchar(150) NOT NULL,
	"description" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "warehouse_variant_alias" (
	"id" serial PRIMARY KEY NOT NULL,
	"warehouse_id" text NOT NULL,
	"core_product_id" integer NOT NULL,
	"variant_option_id" integer NOT NULL,
	"alias" varchar(100) NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "warehouse_warehouse_connection" (
	"id" serial PRIMARY KEY NOT NULL,
	"buyer_warehouse_id" text NOT NULL,
	"supplier_warehouse_id" text NOT NULL,
	"status" "warehouse_warehouse_status" DEFAULT 'pending' NOT NULL,
	"connected_at" timestamp,
	"last_ordered_at" timestamp,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tolet_banner" (
	"id" text PRIMARY KEY NOT NULL,
	"slides" jsonb NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "owner_inventory_snapshot" (
	"id" serial PRIMARY KEY NOT NULL,
	"owner_type" "inventory_owner_type" NOT NULL,
	"owner_id" text NOT NULL,
	"month" text NOT NULL,
	"inventory_value" numeric(16, 2) DEFAULT '0' NOT NULL,
	"product_count" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "todo" (
	"id" serial PRIMARY KEY NOT NULL,
	"text" text NOT NULL,
	"completed" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "address" ADD CONSTRAINT "address_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_invite" ADD CONSTRAINT "admin_invite_admin_user_id_user_id_fk" FOREIGN KEY ("admin_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_invite" ADD CONSTRAINT "admin_invite_invited_user_id_user_id_fk" FOREIGN KEY ("invited_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seller_area_mapping" ADD CONSTRAINT "seller_area_mapping_area_id_area_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."area"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_warehouse_id_user_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_shop_id_user_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "brand" ADD CONSTRAINT "brand_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cart" ADD CONSTRAINT "cart_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cart" ADD CONSTRAINT "cart_direct_shop_id_user_id_fk" FOREIGN KEY ("direct_shop_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cart_item" ADD CONSTRAINT "cart_item_cart_id_cart_id_fk" FOREIGN KEY ("cart_id") REFERENCES "public"."cart"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cart_item" ADD CONSTRAINT "cart_item_product_id_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."product"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cart_item" ADD CONSTRAINT "cart_item_variant_id_product_variant_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variant"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cart_item" ADD CONSTRAINT "cart_item_shop_id_user_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "carton_config" ADD CONSTRAINT "carton_config_variant_id_product_variant_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variant"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "carton" ADD CONSTRAINT "carton_warehouse_id_user_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "carton" ADD CONSTRAINT "carton_carton_config_id_carton_config_id_fk" FOREIGN KEY ("carton_config_id") REFERENCES "public"."carton_config"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "carton" ADD CONSTRAINT "carton_variant_id_product_variant_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variant"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "carton" ADD CONSTRAINT "carton_reserved_for_order_item_id_order_item_id_fk" FOREIGN KEY ("reserved_for_order_item_id") REFERENCES "public"."order_item"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "carton" ADD CONSTRAINT "carton_broken_by_id_user_id_fk" FOREIGN KEY ("broken_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "carton" ADD CONSTRAINT "carton_storage_area_id_warehouse_storage_area_id_fk" FOREIGN KEY ("storage_area_id") REFERENCES "public"."warehouse_storage_area"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_approval_request" ADD CONSTRAINT "catalog_approval_request_requested_by_user_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_approval_request" ADD CONSTRAINT "catalog_approval_request_reviewed_by_user_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_variant" ADD CONSTRAINT "catalog_variant_core_product_id_core_product_identity_id_fk" FOREIGN KEY ("core_product_id") REFERENCES "public"."core_product_identity"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_variant" ADD CONSTRAINT "catalog_variant_brand_id_brand_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brand"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_variant" ADD CONSTRAINT "catalog_variant_variant_option_id_variant_option_id_fk" FOREIGN KEY ("variant_option_id") REFERENCES "public"."variant_option"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_variant" ADD CONSTRAINT "catalog_variant_conversion_target_catalog_variant_id_catalog_variant_id_fk" FOREIGN KEY ("conversion_target_catalog_variant_id") REFERENCES "public"."catalog_variant"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "category" ADD CONSTRAINT "category_type_id_product_type_id_fk" FOREIGN KEY ("type_id") REFERENCES "public"."product_type"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sub_category" ADD CONSTRAINT "sub_category_category_id_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."category"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checkout_promotion" ADD CONSTRAINT "checkout_promotion_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checkout_promotion_redemption" ADD CONSTRAINT "checkout_promotion_redemption_promotion_id_checkout_promotion_id_fk" FOREIGN KEY ("promotion_id") REFERENCES "public"."checkout_promotion"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checkout_promotion_redemption" ADD CONSTRAINT "checkout_promotion_redemption_order_id_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."order"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checkout_promotion_redemption" ADD CONSTRAINT "checkout_promotion_redemption_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checkout_setting" ADD CONSTRAINT "checkout_setting_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complaint" ADD CONSTRAINT "complaint_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complaint" ADD CONSTRAINT "complaint_order_id_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."order"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complaint" ADD CONSTRAINT "complaint_assigned_admin_id_user_id_fk" FOREIGN KEY ("assigned_admin_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complaint_action_log" ADD CONSTRAINT "complaint_action_log_complaint_id_complaint_id_fk" FOREIGN KEY ("complaint_id") REFERENCES "public"."complaint"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complaint_action_log" ADD CONSTRAINT "complaint_action_log_performed_by_user_id_fk" FOREIGN KEY ("performed_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complaint_reply" ADD CONSTRAINT "complaint_reply_complaint_id_complaint_id_fk" FOREIGN KEY ("complaint_id") REFERENCES "public"."complaint"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "complaint_reply" ADD CONSTRAINT "complaint_reply_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_product_generation_template" ADD CONSTRAINT "admin_product_generation_template_core_product_id_core_product_identity_id_fk" FOREIGN KEY ("core_product_id") REFERENCES "public"."core_product_identity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_product_generation_template" ADD CONSTRAINT "admin_product_generation_template_created_by_id_user_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core_product_identity" ADD CONSTRAINT "core_product_identity_category_id_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."category"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core_product_identity" ADD CONSTRAINT "core_product_identity_sub_category_id_sub_category_id_fk" FOREIGN KEY ("sub_category_id") REFERENCES "public"."sub_category"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core_product_identity" ADD CONSTRAINT "core_product_identity_created_by_id_user_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_product_generation_template" ADD CONSTRAINT "shop_product_generation_template_core_product_id_core_product_identity_id_fk" FOREIGN KEY ("core_product_id") REFERENCES "public"."core_product_identity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_product_generation_template" ADD CONSTRAINT "shop_product_generation_template_shop_id_user_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_product_generation_template" ADD CONSTRAINT "shop_product_generation_template_created_by_id_user_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_product_generation_template" ADD CONSTRAINT "warehouse_product_generation_template_core_product_id_core_product_identity_id_fk" FOREIGN KEY ("core_product_id") REFERENCES "public"."core_product_identity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_product_generation_template" ADD CONSTRAINT "warehouse_product_generation_template_warehouse_id_user_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_product_generation_template" ADD CONSTRAINT "warehouse_product_generation_template_created_by_id_user_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_assignment" ADD CONSTRAINT "customer_assignment_warehouse_id_user_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_assignment" ADD CONSTRAINT "customer_assignment_customer_id_user_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_assignment" ADD CONSTRAINT "customer_assignment_salesman_id_user_id_fk" FOREIGN KEY ("salesman_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_assignment" ADD CONSTRAINT "customer_assignment_assigned_by_user_id_fk" FOREIGN KEY ("assigned_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_home_tab_product" ADD CONSTRAINT "customer_home_tab_product_tab_id_customer_home_tab_id_fk" FOREIGN KEY ("tab_id") REFERENCES "public"."customer_home_tab"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "damage_entry" ADD CONSTRAINT "damage_entry_shop_id_user_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "damage_entry" ADD CONSTRAINT "damage_entry_created_by_id_user_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "damage_entry_item" ADD CONSTRAINT "damage_entry_item_damage_entry_id_damage_entry_id_fk" FOREIGN KEY ("damage_entry_id") REFERENCES "public"."damage_entry"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "damage_entry_item" ADD CONSTRAINT "damage_entry_item_inventory_id_inventory_id_fk" FOREIGN KEY ("inventory_id") REFERENCES "public"."inventory"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "damage_entry_item" ADD CONSTRAINT "damage_entry_item_variant_id_product_variant_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variant"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "day_close" ADD CONSTRAINT "day_close_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "day_close" ADD CONSTRAINT "day_close_closed_by_id_user_id_fk" FOREIGN KEY ("closed_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_area" ADD CONSTRAINT "delivery_area_warehouse_id_user_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_schedule" ADD CONSTRAINT "delivery_schedule_area_id_delivery_area_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."delivery_area"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_schedule" ADD CONSTRAINT "delivery_schedule_warehouse_id_user_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_schedule" ADD CONSTRAINT "delivery_schedule_default_rider_id_user_id_fk" FOREIGN KEY ("default_rider_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_kpi" ADD CONSTRAINT "delivery_kpi_deliveryman_id_user_id_fk" FOREIGN KEY ("deliveryman_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_location_ping" ADD CONSTRAINT "delivery_location_ping_group_id_delivery_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."delivery_group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_location_ping" ADD CONSTRAINT "delivery_location_ping_deliveryman_id_user_id_fk" FOREIGN KEY ("deliveryman_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_rule" ADD CONSTRAINT "delivery_rule_area_id_area_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."area"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_group" ADD CONSTRAINT "delivery_group_deliveryman_id_user_id_fk" FOREIGN KEY ("deliveryman_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_group" ADD CONSTRAINT "delivery_group_warehouse_id_user_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_group" ADD CONSTRAINT "delivery_group_shop_id_user_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_group" ADD CONSTRAINT "delivery_group_approved_by_user_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_group_invoice" ADD CONSTRAINT "delivery_group_invoice_group_id_delivery_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."delivery_group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_group_invoice" ADD CONSTRAINT "delivery_group_invoice_invoice_id_invoice_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoice"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empty_pack" ADD CONSTRAINT "empty_pack_delivery_group_invoice_id_delivery_group_invoice_id_fk" FOREIGN KEY ("delivery_group_invoice_id") REFERENCES "public"."delivery_group_invoice"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empty_pack" ADD CONSTRAINT "empty_pack_shop_id_user_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empty_pack" ADD CONSTRAINT "empty_pack_invoice_id_invoice_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoice"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empty_pack" ADD CONSTRAINT "empty_pack_order_item_id_order_item_id_fk" FOREIGN KEY ("order_item_id") REFERENCES "public"."order_item"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empty_pack" ADD CONSTRAINT "empty_pack_variant_id_product_variant_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variant"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empty_pack" ADD CONSTRAINT "empty_pack_brand_id_brand_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brand"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empty_pack" ADD CONSTRAINT "empty_pack_submitted_to_user_id_fk" FOREIGN KEY ("submitted_to") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empty_pack" ADD CONSTRAINT "empty_pack_verified_by_user_id_fk" FOREIGN KEY ("verified_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empty_pack_movement" ADD CONSTRAINT "empty_pack_movement_variant_id_product_variant_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variant"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empty_pack_movement" ADD CONSTRAINT "empty_pack_movement_order_id_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."order"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empty_pack_movement" ADD CONSTRAINT "empty_pack_movement_order_item_id_order_item_id_fk" FOREIGN KEY ("order_item_id") REFERENCES "public"."order_item"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empty_pack_movement" ADD CONSTRAINT "empty_pack_movement_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empty_pack_stock" ADD CONSTRAINT "empty_pack_stock_variant_id_product_variant_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variant"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estimate" ADD CONSTRAINT "estimate_customer_id_user_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estimate" ADD CONSTRAINT "estimate_salesman_id_user_id_fk" FOREIGN KEY ("salesman_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estimate" ADD CONSTRAINT "estimate_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estimate" ADD CONSTRAINT "estimate_warehouse_id_user_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estimate_item" ADD CONSTRAINT "estimate_item_estimate_id_estimate_id_fk" FOREIGN KEY ("estimate_id") REFERENCES "public"."estimate"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estimate_item" ADD CONSTRAINT "estimate_item_product_id_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."product"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estimate_item" ADD CONSTRAINT "estimate_item_variant_id_product_variant_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variant"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expense_category" ADD CONSTRAINT "expense_category_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expense" ADD CONSTRAINT "expense_category_id_expense_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."expense_category"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expense" ADD CONSTRAINT "expense_payee_id_payee_id_fk" FOREIGN KEY ("payee_id") REFERENCES "public"."payee"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expense" ADD CONSTRAINT "expense_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_account" ADD CONSTRAINT "finance_account_category_id_finance_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."finance_category"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_account" ADD CONSTRAINT "finance_account_parent_account_id_finance_account_id_fk" FOREIGN KEY ("parent_account_id") REFERENCES "public"."finance_account"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_account" ADD CONSTRAINT "finance_account_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_category" ADD CONSTRAINT "finance_category_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_payment_account" ADD CONSTRAINT "finance_payment_account_finance_account_id_finance_account_id_fk" FOREIGN KEY ("finance_account_id") REFERENCES "public"."finance_account"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_payment_account" ADD CONSTRAINT "finance_payment_account_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financial_ledger" ADD CONSTRAINT "financial_ledger_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory" ADD CONSTRAINT "inventory_variant_id_product_variant_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variant"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_movement" ADD CONSTRAINT "inventory_movement_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_movement" ADD CONSTRAINT "inventory_movement_variant_id_product_variant_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variant"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_movement" ADD CONSTRAINT "inventory_movement_order_id_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."order"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_movement" ADD CONSTRAINT "inventory_movement_order_item_id_order_item_id_fk" FOREIGN KEY ("order_item_id") REFERENCES "public"."order_item"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_movement" ADD CONSTRAINT "inventory_movement_purchase_id_purchase_id_fk" FOREIGN KEY ("purchase_id") REFERENCES "public"."purchase"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_movement" ADD CONSTRAINT "inventory_movement_purchase_item_id_purchase_item_id_fk" FOREIGN KEY ("purchase_item_id") REFERENCES "public"."purchase_item"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_movement" ADD CONSTRAINT "inventory_movement_reverses_movement_id_inventory_movement_id_fk" FOREIGN KEY ("reverses_movement_id") REFERENCES "public"."inventory_movement"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_movement" ADD CONSTRAINT "inventory_movement_created_by_id_user_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invite" ADD CONSTRAINT "invite_inviter_user_id_user_id_fk" FOREIGN KEY ("inviter_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invite" ADD CONSTRAINT "invite_invited_user_id_user_id_fk" FOREIGN KEY ("invited_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_order_id_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."order"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_customer_id_user_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_parent_invoice_id_invoice_id_fk" FOREIGN KEY ("parent_invoice_id") REFERENCES "public"."invoice"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_deliveryman_id_user_id_fk" FOREIGN KEY ("deliveryman_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_item" ADD CONSTRAINT "invoice_item_invoice_id_invoice_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoice"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_item" ADD CONSTRAINT "invoice_item_order_item_id_order_item_id_fk" FOREIGN KEY ("order_item_id") REFERENCES "public"."order_item"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_item" ADD CONSTRAINT "invoice_item_product_id_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."product"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_item" ADD CONSTRAINT "invoice_item_variant_id_product_variant_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variant"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_request" ADD CONSTRAINT "item_request_customer_id_user_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_request" ADD CONSTRAINT "item_request_suggested_product_id_product_id_fk" FOREIGN KEY ("suggested_product_id") REFERENCES "public"."product"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_request" ADD CONSTRAINT "item_request_processed_by_id_user_id_fk" FOREIGN KEY ("processed_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journal_entry" ADD CONSTRAINT "journal_entry_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journal_entry" ADD CONSTRAINT "journal_entry_created_by_id_user_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journal_line" ADD CONSTRAINT "journal_line_journal_entry_id_journal_entry_id_fk" FOREIGN KEY ("journal_entry_id") REFERENCES "public"."journal_entry"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journal_line" ADD CONSTRAINT "journal_line_finance_account_id_finance_account_id_fk" FOREIGN KEY ("finance_account_id") REFERENCES "public"."finance_account"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kyc_verification" ADD CONSTRAINT "kyc_verification_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kyc_verification" ADD CONSTRAINT "kyc_verification_reviewed_by_user_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retailer_subscription" ADD CONSTRAINT "retailer_subscription_shop_id_user_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retailer_subscription" ADD CONSTRAINT "retailer_subscription_plan_id_retailer_subscription_plan_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."retailer_subscription_plan"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retailer_subscription" ADD CONSTRAINT "retailer_subscription_purchase_id_retailer_subscription_purchase_id_fk" FOREIGN KEY ("purchase_id") REFERENCES "public"."retailer_subscription_purchase"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retailer_subscription_plan" ADD CONSTRAINT "retailer_subscription_plan_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retailer_subscription_purchase" ADD CONSTRAINT "retailer_subscription_purchase_shop_id_user_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retailer_subscription_purchase" ADD CONSTRAINT "retailer_subscription_purchase_plan_id_retailer_subscription_plan_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."retailer_subscription_plan"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketing_material_request" ADD CONSTRAINT "marketing_material_request_material_id_marketing_material_id_fk" FOREIGN KEY ("material_id") REFERENCES "public"."marketing_material"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketing_material_request" ADD CONSTRAINT "marketing_material_request_requested_by_user_id_user_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketing_material_request" ADD CONSTRAINT "marketing_material_request_reviewed_by_user_id_user_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "open_order_bid" ADD CONSTRAINT "open_order_bid_sub_order_id_order_id_fk" FOREIGN KEY ("sub_order_id") REFERENCES "public"."order"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "open_order_bid" ADD CONSTRAINT "open_order_bid_shop_id_user_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "open_order_bid_item" ADD CONSTRAINT "open_order_bid_item_bid_id_open_order_bid_id_fk" FOREIGN KEY ("bid_id") REFERENCES "public"."open_order_bid"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "open_order_bid_item" ADD CONSTRAINT "open_order_bid_item_order_item_id_order_item_id_fk" FOREIGN KEY ("order_item_id") REFERENCES "public"."order_item"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "open_order_bid_item" ADD CONSTRAINT "open_order_bid_item_inventory_id_inventory_id_fk" FOREIGN KEY ("inventory_id") REFERENCES "public"."inventory"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order" ADD CONSTRAINT "order_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order" ADD CONSTRAINT "order_shop_id_user_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order" ADD CONSTRAINT "order_warehouse_id_user_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_item" ADD CONSTRAINT "order_item_order_id_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."order"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_item" ADD CONSTRAINT "order_item_product_id_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."product"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_item" ADD CONSTRAINT "order_item_variant_id_product_variant_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variant"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_item" ADD CONSTRAINT "order_item_target_variant_id_product_variant_id_fk" FOREIGN KEY ("target_variant_id") REFERENCES "public"."product_variant"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_item" ADD CONSTRAINT "order_item_catalog_variant_id_catalog_variant_id_fk" FOREIGN KEY ("catalog_variant_id") REFERENCES "public"."catalog_variant"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_return" ADD CONSTRAINT "order_return_order_id_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."order"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_return" ADD CONSTRAINT "order_return_invoice_id_invoice_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoice"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_return" ADD CONSTRAINT "order_return_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_return" ADD CONSTRAINT "order_return_submitted_by_user_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_return" ADD CONSTRAINT "order_return_processed_by_user_id_fk" FOREIGN KEY ("processed_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_return" ADD CONSTRAINT "order_return_collected_by_user_id_fk" FOREIGN KEY ("collected_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payee" ADD CONSTRAINT "payee_added_by_user_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_order_id_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."order"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_purchase_id_purchase_id_fk" FOREIGN KEY ("purchase_id") REFERENCES "public"."purchase"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_payment_account_id_finance_payment_account_id_fk" FOREIGN KEY ("payment_account_id") REFERENCES "public"."finance_payment_account"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_related_payment_id_payment_id_fk" FOREIGN KEY ("related_payment_id") REFERENCES "public"."payment"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_allocation" ADD CONSTRAINT "payment_allocation_payment_id_payment_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payment"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_allocation" ADD CONSTRAINT "payment_allocation_invoice_id_invoice_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoice"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product" ADD CONSTRAINT "product_category_id_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."category"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product" ADD CONSTRAINT "product_sub_category_id_sub_category_id_fk" FOREIGN KEY ("sub_category_id") REFERENCES "public"."sub_category"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product" ADD CONSTRAINT "product_brand_id_brand_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brand"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product" ADD CONSTRAINT "product_core_product_id_core_product_identity_id_fk" FOREIGN KEY ("core_product_id") REFERENCES "public"."core_product_identity"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product" ADD CONSTRAINT "product_created_by_warehouse_id_user_id_fk" FOREIGN KEY ("created_by_warehouse_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product" ADD CONSTRAINT "product_created_by_id_user_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product" ADD CONSTRAINT "product_derived_from_product_id_product_id_fk" FOREIGN KEY ("derived_from_product_id") REFERENCES "public"."product"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_brand" ADD CONSTRAINT "product_brand_product_id_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."product"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_brand" ADD CONSTRAINT "product_brand_brand_id_brand_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brand"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_image" ADD CONSTRAINT "product_image_product_id_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."product"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_variant_price" ADD CONSTRAINT "product_variant_price_product_id_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."product"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_variant_price" ADD CONSTRAINT "product_variant_price_variant_option_id_variant_option_id_fk" FOREIGN KEY ("variant_option_id") REFERENCES "public"."variant_option"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_variant_price" ADD CONSTRAINT "product_variant_price_brand_id_brand_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brand"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_identity_request" ADD CONSTRAINT "product_identity_request_requested_by_user_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_identity_request" ADD CONSTRAINT "product_identity_request_reviewed_by_user_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_pack_rule" ADD CONSTRAINT "product_pack_rule_product_id_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."product"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_type_rule_setting" ADD CONSTRAINT "product_type_rule_setting_product_type_id_product_type_id_fk" FOREIGN KEY ("product_type_id") REFERENCES "public"."product_type"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_variant" ADD CONSTRAINT "product_variant_product_id_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."product"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_variant" ADD CONSTRAINT "product_variant_brand_id_brand_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brand"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_variant" ADD CONSTRAINT "product_variant_source_variant_price_id_product_variant_price_id_fk" FOREIGN KEY ("source_variant_price_id") REFERENCES "public"."product_variant_price"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_variant" ADD CONSTRAINT "product_variant_source_variant_option_id_variant_option_id_fk" FOREIGN KEY ("source_variant_option_id") REFERENCES "public"."variant_option"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_variant" ADD CONSTRAINT "product_variant_catalog_variant_id_catalog_variant_id_fk" FOREIGN KEY ("catalog_variant_id") REFERENCES "public"."catalog_variant"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase" ADD CONSTRAINT "purchase_supplier_id_supplier_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."supplier"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase" ADD CONSTRAINT "purchase_warehouse_id_user_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase" ADD CONSTRAINT "purchase_payment_account_id_finance_payment_account_id_fk" FOREIGN KEY ("payment_account_id") REFERENCES "public"."finance_payment_account"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase" ADD CONSTRAINT "purchase_created_by_id_user_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_item" ADD CONSTRAINT "purchase_item_purchase_id_purchase_id_fk" FOREIGN KEY ("purchase_id") REFERENCES "public"."purchase"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_item" ADD CONSTRAINT "purchase_item_variant_id_product_variant_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variant"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_event" ADD CONSTRAINT "purchase_event_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_event" ADD CONSTRAINT "purchase_event_order_id_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."order"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_event" ADD CONSTRAINT "purchase_event_purchase_id_purchase_id_fk" FOREIGN KEY ("purchase_id") REFERENCES "public"."purchase"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_event" ADD CONSTRAINT "purchase_event_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retailer_offer" ADD CONSTRAINT "retailer_offer_shop_id_user_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retailer_offer" ADD CONSTRAINT "retailer_offer_template_id_offer_template_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."offer_template"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retailer_offer" ADD CONSTRAINT "retailer_offer_product_id_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."product"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retailer_offer" ADD CONSTRAINT "retailer_offer_variant_id_product_variant_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variant"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retailer_offer" ADD CONSTRAINT "retailer_offer_category_id_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."category"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retailer_offer_application" ADD CONSTRAINT "retailer_offer_application_retailer_offer_id_retailer_offer_id_fk" FOREIGN KEY ("retailer_offer_id") REFERENCES "public"."retailer_offer"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retailer_offer_application" ADD CONSTRAINT "retailer_offer_application_shop_id_user_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retailer_offer_application" ADD CONSTRAINT "retailer_offer_application_pos_sale_id_warehouse_pos_sale_id_fk" FOREIGN KEY ("pos_sale_id") REFERENCES "public"."warehouse_pos_sale"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retailer_offer_application" ADD CONSTRAINT "retailer_offer_application_order_id_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."order"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_review" ADD CONSTRAINT "product_review_product_id_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."product"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_review" ADD CONSTRAINT "product_review_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reward" ADD CONSTRAINT "reward_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reward" ADD CONSTRAINT "reward_invite_id_invite_id_fk" FOREIGN KEY ("invite_id") REFERENCES "public"."invite"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reward" ADD CONSTRAINT "reward_approved_by_user_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_model_product" ADD CONSTRAINT "sales_model_product_sales_model_id_sales_model_id_fk" FOREIGN KEY ("sales_model_id") REFERENCES "public"."sales_model"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_model_product" ADD CONSTRAINT "sales_model_product_product_id_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."product"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_model_assignment" ADD CONSTRAINT "shop_model_assignment_sales_model_id_sales_model_id_fk" FOREIGN KEY ("sales_model_id") REFERENCES "public"."sales_model"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "salesman_area_assignment" ADD CONSTRAINT "salesman_area_assignment_warehouse_id_user_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "salesman_area_assignment" ADD CONSTRAINT "salesman_area_assignment_salesman_id_user_id_fk" FOREIGN KEY ("salesman_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "salesman_area_assignment" ADD CONSTRAINT "salesman_area_assignment_area_id_delivery_area_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."delivery_area"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "salesman_area_assignment" ADD CONSTRAINT "salesman_area_assignment_assigned_by_user_id_fk" FOREIGN KEY ("assigned_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seller_application" ADD CONSTRAINT "seller_application_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seller_application" ADD CONSTRAINT "seller_application_product_type_id_product_type_id_fk" FOREIGN KEY ("product_type_id") REFERENCES "public"."product_type"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seller_application" ADD CONSTRAINT "seller_application_reviewed_by_user_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_category_assignment" ADD CONSTRAINT "shop_category_assignment_shop_id_user_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_category_assignment" ADD CONSTRAINT "shop_category_assignment_category_id_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."category"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_category_assignment" ADD CONSTRAINT "shop_category_assignment_subcategory_id_sub_category_id_fk" FOREIGN KEY ("subcategory_id") REFERENCES "public"."sub_category"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_category_assignment" ADD CONSTRAINT "shop_category_assignment_assigned_by_user_id_fk" FOREIGN KEY ("assigned_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_follower" ADD CONSTRAINT "shop_follower_consumer_id_user_id_fk" FOREIGN KEY ("consumer_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_follower" ADD CONSTRAINT "shop_follower_shop_id_user_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_follower" ADD CONSTRAINT "warehouse_follower_follower_id_user_id_fk" FOREIGN KEY ("follower_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_follower" ADD CONSTRAINT "warehouse_follower_warehouse_id_user_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_permission_audit" ADD CONSTRAINT "shop_permission_audit_shop_id_user_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_permission_audit" ADD CONSTRAINT "shop_permission_audit_role_id_shop_role_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."shop_role"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_permission_audit" ADD CONSTRAINT "shop_permission_audit_changed_by_user_id_user_id_fk" FOREIGN KEY ("changed_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_permission_audit" ADD CONSTRAINT "shop_permission_audit_subject_user_id_user_id_fk" FOREIGN KEY ("subject_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_role" ADD CONSTRAINT "shop_role_shop_id_user_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_role_permission" ADD CONSTRAINT "shop_role_permission_role_id_shop_role_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."shop_role"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_user_role" ADD CONSTRAINT "shop_user_role_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_user_role" ADD CONSTRAINT "shop_user_role_shop_id_user_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_user_role" ADD CONSTRAINT "shop_user_role_role_id_shop_role_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."shop_role"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_warehouse_connection" ADD CONSTRAINT "shop_warehouse_connection_shop_id_user_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_warehouse_connection" ADD CONSTRAINT "shop_warehouse_connection_warehouse_id_user_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_adjustment" ADD CONSTRAINT "stock_adjustment_warehouse_id_user_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_adjustment" ADD CONSTRAINT "stock_adjustment_created_by_id_user_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_adjustment_item" ADD CONSTRAINT "stock_adjustment_item_adjustment_id_stock_adjustment_id_fk" FOREIGN KEY ("adjustment_id") REFERENCES "public"."stock_adjustment"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_adjustment_item" ADD CONSTRAINT "stock_adjustment_item_variant_id_product_variant_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variant"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_entry" ADD CONSTRAINT "stock_entry_warehouse_id_user_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_entry" ADD CONSTRAINT "stock_entry_receipt_id_stock_receipt_id_fk" FOREIGN KEY ("receipt_id") REFERENCES "public"."stock_receipt"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_entry" ADD CONSTRAINT "stock_entry_variant_id_product_variant_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variant"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_entry" ADD CONSTRAINT "stock_entry_supplier_id_supplier_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."supplier"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_entry" ADD CONSTRAINT "stock_entry_storage_area_id_warehouse_storage_area_id_fk" FOREIGN KEY ("storage_area_id") REFERENCES "public"."warehouse_storage_area"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_entry" ADD CONSTRAINT "stock_entry_carton_config_id_carton_config_id_fk" FOREIGN KEY ("carton_config_id") REFERENCES "public"."carton_config"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_receipt" ADD CONSTRAINT "stock_receipt_warehouse_id_user_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_receipt" ADD CONSTRAINT "stock_receipt_supplier_id_supplier_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."supplier"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_receipt" ADD CONSTRAINT "stock_receipt_storage_area_id_warehouse_storage_area_id_fk" FOREIGN KEY ("storage_area_id") REFERENCES "public"."warehouse_storage_area"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "store_item_request" ADD CONSTRAINT "store_item_request_shop_id_user_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "store_item_request" ADD CONSTRAINT "store_item_request_customer_id_user_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier" ADD CONSTRAINT "supplier_category_id_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."category"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier" ADD CONSTRAINT "supplier_added_by_user_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_ticket" ADD CONSTRAINT "support_ticket_customer_id_user_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_ticket" ADD CONSTRAINT "support_ticket_assigned_to_id_user_id_fk" FOREIGN KEY ("assigned_to_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_ticket" ADD CONSTRAINT "support_ticket_escalated_by_user_id_fk" FOREIGN KEY ("escalated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_ticket_attachment" ADD CONSTRAINT "support_ticket_attachment_ticket_id_support_ticket_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."support_ticket"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_ticket_attachment" ADD CONSTRAINT "support_ticket_attachment_uploaded_by_user_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_ticket_note" ADD CONSTRAINT "support_ticket_note_ticket_id_support_ticket_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."support_ticket"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_ticket_note" ADD CONSTRAINT "support_ticket_note_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_ticket_reply" ADD CONSTRAINT "support_ticket_reply_ticket_id_support_ticket_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."support_ticket"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_ticket_reply" ADD CONSTRAINT "support_ticket_reply_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tolet_booking_request" ADD CONSTRAINT "tolet_booking_request_listing_id_tolet_unit_listing_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."tolet_unit_listing"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tolet_booking_request" ADD CONSTRAINT "tolet_booking_request_requester_user_id_user_id_fk" FOREIGN KEY ("requester_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tolet_property" ADD CONSTRAINT "tolet_property_owner_user_id_user_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tolet_unit" ADD CONSTRAINT "tolet_unit_property_id_tolet_property_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."tolet_property"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tolet_unit_listing" ADD CONSTRAINT "tolet_unit_listing_unit_id_tolet_unit_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."tolet_unit"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tolet_alert_notification" ADD CONSTRAINT "tolet_alert_notification_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tolet_alert_notification" ADD CONSTRAINT "tolet_alert_notification_listing_id_tolet_unit_listing_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."tolet_unit_listing"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tolet_rent_payment" ADD CONSTRAINT "tolet_rent_payment_contract_id_tolet_rental_contract_id_fk" FOREIGN KEY ("contract_id") REFERENCES "public"."tolet_rental_contract"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tolet_rental_alert" ADD CONSTRAINT "tolet_rental_alert_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tolet_rental_alert" ADD CONSTRAINT "tolet_rental_alert_source_contract_id_tolet_rental_contract_id_fk" FOREIGN KEY ("source_contract_id") REFERENCES "public"."tolet_rental_contract"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tolet_rental_comment" ADD CONSTRAINT "tolet_rental_comment_contract_id_tolet_rental_contract_id_fk" FOREIGN KEY ("contract_id") REFERENCES "public"."tolet_rental_contract"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tolet_rental_comment" ADD CONSTRAINT "tolet_rental_comment_author_user_id_user_id_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tolet_rental_contract" ADD CONSTRAINT "tolet_rental_contract_booking_request_id_tolet_booking_request_id_fk" FOREIGN KEY ("booking_request_id") REFERENCES "public"."tolet_booking_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tolet_rental_contract" ADD CONSTRAINT "tolet_rental_contract_property_id_tolet_property_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."tolet_property"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tolet_rental_contract" ADD CONSTRAINT "tolet_rental_contract_unit_id_tolet_unit_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."tolet_unit"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tolet_rental_contract" ADD CONSTRAINT "tolet_rental_contract_owner_user_id_user_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tolet_rental_contract" ADD CONSTRAINT "tolet_rental_contract_tenant_user_id_user_id_fk" FOREIGN KEY ("tenant_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_profile" ADD CONSTRAINT "user_profile_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "variant_conversion_map" ADD CONSTRAINT "variant_conversion_map_from_variant_id_product_variant_id_fk" FOREIGN KEY ("from_variant_id") REFERENCES "public"."product_variant"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "variant_conversion_map" ADD CONSTRAINT "variant_conversion_map_to_variant_id_product_variant_id_fk" FOREIGN KEY ("to_variant_id") REFERENCES "public"."product_variant"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "variant_option" ADD CONSTRAINT "variant_option_type_id_product_type_id_fk" FOREIGN KEY ("type_id") REFERENCES "public"."product_type"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "variant_option" ADD CONSTRAINT "variant_option_category_id_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."category"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "variant_option" ADD CONSTRAINT "variant_option_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallet" ADD CONSTRAINT "wallet_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_application" ADD CONSTRAINT "warehouse_application_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_application" ADD CONSTRAINT "warehouse_application_product_type_id_product_type_id_fk" FOREIGN KEY ("product_type_id") REFERENCES "public"."product_type"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_application" ADD CONSTRAINT "warehouse_application_reviewed_by_user_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_category_assignment" ADD CONSTRAINT "warehouse_category_assignment_warehouse_id_user_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_category_assignment" ADD CONSTRAINT "warehouse_category_assignment_category_id_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."category"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_category_assignment" ADD CONSTRAINT "warehouse_category_assignment_subcategory_id_sub_category_id_fk" FOREIGN KEY ("subcategory_id") REFERENCES "public"."sub_category"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_category_assignment" ADD CONSTRAINT "warehouse_category_assignment_assigned_by_user_id_fk" FOREIGN KEY ("assigned_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_damage_entry" ADD CONSTRAINT "warehouse_damage_entry_warehouse_id_user_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_damage_entry" ADD CONSTRAINT "warehouse_damage_entry_created_by_id_user_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_damage_entry" ADD CONSTRAINT "warehouse_damage_entry_reversed_by_id_user_id_fk" FOREIGN KEY ("reversed_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_damage_item" ADD CONSTRAINT "warehouse_damage_item_damage_entry_id_warehouse_damage_entry_id_fk" FOREIGN KEY ("damage_entry_id") REFERENCES "public"."warehouse_damage_entry"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_damage_item" ADD CONSTRAINT "warehouse_damage_item_inventory_id_inventory_id_fk" FOREIGN KEY ("inventory_id") REFERENCES "public"."inventory"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_damage_item" ADD CONSTRAINT "warehouse_damage_item_variant_id_product_variant_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variant"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_damage_item" ADD CONSTRAINT "warehouse_damage_item_stock_entry_id_stock_entry_id_fk" FOREIGN KEY ("stock_entry_id") REFERENCES "public"."stock_entry"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_damage_item" ADD CONSTRAINT "warehouse_damage_item_carton_id_carton_id_fk" FOREIGN KEY ("carton_id") REFERENCES "public"."carton"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_damage_movement" ADD CONSTRAINT "warehouse_damage_movement_damage_entry_id_warehouse_damage_entry_id_fk" FOREIGN KEY ("damage_entry_id") REFERENCES "public"."warehouse_damage_entry"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_damage_movement" ADD CONSTRAINT "warehouse_damage_movement_damage_item_id_warehouse_damage_item_id_fk" FOREIGN KEY ("damage_item_id") REFERENCES "public"."warehouse_damage_item"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_damage_movement" ADD CONSTRAINT "warehouse_damage_movement_warehouse_id_user_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_damage_movement" ADD CONSTRAINT "warehouse_damage_movement_inventory_id_inventory_id_fk" FOREIGN KEY ("inventory_id") REFERENCES "public"."inventory"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_damage_movement" ADD CONSTRAINT "warehouse_damage_movement_carton_id_carton_id_fk" FOREIGN KEY ("carton_id") REFERENCES "public"."carton"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_damage_movement" ADD CONSTRAINT "warehouse_damage_movement_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_damage_movement" ADD CONSTRAINT "warehouse_damage_movement_approved_by_id_user_id_fk" FOREIGN KEY ("approved_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_due_collection" ADD CONSTRAINT "warehouse_due_collection_warehouse_id_user_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_due_collection" ADD CONSTRAINT "warehouse_due_collection_collected_by_id_user_id_fk" FOREIGN KEY ("collected_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_pos_cart" ADD CONSTRAINT "warehouse_pos_cart_warehouse_id_user_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_pos_cart" ADD CONSTRAINT "warehouse_pos_cart_shop_id_user_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_pos_cart" ADD CONSTRAINT "warehouse_pos_cart_customer_id_warehouse_pos_customer_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."warehouse_pos_customer"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_pos_cart" ADD CONSTRAINT "warehouse_pos_cart_held_by_id_user_id_fk" FOREIGN KEY ("held_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_pos_customer" ADD CONSTRAINT "warehouse_pos_customer_warehouse_id_user_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_pos_customer" ADD CONSTRAINT "warehouse_pos_customer_shop_id_user_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_pos_customer" ADD CONSTRAINT "warehouse_pos_customer_linked_user_id_user_id_fk" FOREIGN KEY ("linked_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_pos_customer" ADD CONSTRAINT "warehouse_pos_customer_created_by_id_user_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_pos_payment" ADD CONSTRAINT "warehouse_pos_payment_sale_id_warehouse_pos_sale_id_fk" FOREIGN KEY ("sale_id") REFERENCES "public"."warehouse_pos_sale"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_pos_payment" ADD CONSTRAINT "warehouse_pos_payment_payment_account_id_finance_payment_account_id_fk" FOREIGN KEY ("payment_account_id") REFERENCES "public"."finance_payment_account"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_pos_payment" ADD CONSTRAINT "warehouse_pos_payment_created_by_id_user_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_pos_sale" ADD CONSTRAINT "warehouse_pos_sale_warehouse_id_user_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_pos_sale" ADD CONSTRAINT "warehouse_pos_sale_shop_id_user_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_pos_sale" ADD CONSTRAINT "warehouse_pos_sale_customer_id_warehouse_pos_customer_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."warehouse_pos_customer"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_pos_sale" ADD CONSTRAINT "warehouse_pos_sale_responsible_person_id_user_id_fk" FOREIGN KEY ("responsible_person_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_pos_sale" ADD CONSTRAINT "warehouse_pos_sale_held_cart_id_warehouse_pos_cart_id_fk" FOREIGN KEY ("held_cart_id") REFERENCES "public"."warehouse_pos_cart"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_pos_sale" ADD CONSTRAINT "warehouse_pos_sale_sold_by_id_user_id_fk" FOREIGN KEY ("sold_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_pos_sale" ADD CONSTRAINT "warehouse_pos_sale_voided_by_id_user_id_fk" FOREIGN KEY ("voided_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_pos_sale_item" ADD CONSTRAINT "warehouse_pos_sale_item_sale_id_warehouse_pos_sale_id_fk" FOREIGN KEY ("sale_id") REFERENCES "public"."warehouse_pos_sale"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_pos_sale_item" ADD CONSTRAINT "warehouse_pos_sale_item_variant_id_product_variant_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variant"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_pos_sale_item" ADD CONSTRAINT "warehouse_pos_sale_item_product_id_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."product"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_storage_area" ADD CONSTRAINT "warehouse_storage_area_warehouse_id_user_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_variant_alias" ADD CONSTRAINT "warehouse_variant_alias_warehouse_id_user_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_variant_alias" ADD CONSTRAINT "warehouse_variant_alias_core_product_id_core_product_identity_id_fk" FOREIGN KEY ("core_product_id") REFERENCES "public"."core_product_identity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_variant_alias" ADD CONSTRAINT "warehouse_variant_alias_variant_option_id_variant_option_id_fk" FOREIGN KEY ("variant_option_id") REFERENCES "public"."variant_option"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_warehouse_connection" ADD CONSTRAINT "warehouse_warehouse_connection_buyer_warehouse_id_user_id_fk" FOREIGN KEY ("buyer_warehouse_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warehouse_warehouse_connection" ADD CONSTRAINT "warehouse_warehouse_connection_supplier_warehouse_id_user_id_fk" FOREIGN KEY ("supplier_warehouse_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "address_userId_idx" ON "address" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "admin_invite_admin_idx" ON "admin_invite" USING btree ("admin_user_id");--> statement-breakpoint
CREATE INDEX "admin_invite_phone_idx" ON "admin_invite" USING btree ("invited_phone");--> statement-breakpoint
CREATE INDEX "admin_invite_status_idx" ON "admin_invite" USING btree ("status");--> statement-breakpoint
CREATE INDEX "sellerArea_seller_idx" ON "seller_area_mapping" USING btree ("seller_id");--> statement-breakpoint
CREATE INDEX "sellerArea_area_idx" ON "seller_area_mapping" USING btree ("area_id");--> statement-breakpoint
CREATE INDEX "account_userId_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "session_userId_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "user_warehouseId_idx" ON "user" USING btree ("warehouse_id");--> statement-breakpoint
CREATE INDEX "user_shopId_idx" ON "user" USING btree ("shop_id");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "cart_userId_idx" ON "cart" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "cart_mode_idx" ON "cart" USING btree ("mode");--> statement-breakpoint
CREATE INDEX "cart_directShopId_idx" ON "cart" USING btree ("direct_shop_id");--> statement-breakpoint
CREATE INDEX "cartItem_cartId_idx" ON "cart_item" USING btree ("cart_id");--> statement-breakpoint
CREATE INDEX "cartItem_productId_idx" ON "cart_item" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "cartItem_variantId_idx" ON "cart_item" USING btree ("variant_id");--> statement-breakpoint
CREATE INDEX "cartItem_shopId_idx" ON "cart_item" USING btree ("shop_id");--> statement-breakpoint
CREATE INDEX "cartonConfig_variantId_idx" ON "carton_config" USING btree ("variant_id");--> statement-breakpoint
CREATE INDEX "carton_warehouseId_idx" ON "carton" USING btree ("warehouse_id");--> statement-breakpoint
CREATE INDEX "carton_variantId_idx" ON "carton" USING btree ("variant_id");--> statement-breakpoint
CREATE INDEX "carton_status_idx" ON "carton" USING btree ("status");--> statement-breakpoint
CREATE INDEX "carton_reservedOrderItem_idx" ON "carton" USING btree ("reserved_for_order_item_id");--> statement-breakpoint
CREATE INDEX "carton_cartonId_idx" ON "carton" USING btree ("carton_id");--> statement-breakpoint
CREATE INDEX "catalogApprovalRequest_requestedBy_idx" ON "catalog_approval_request" USING btree ("requested_by");--> statement-breakpoint
CREATE INDEX "catalogApprovalRequest_requestType_idx" ON "catalog_approval_request" USING btree ("request_type");--> statement-breakpoint
CREATE INDEX "catalogApprovalRequest_status_idx" ON "catalog_approval_request" USING btree ("status");--> statement-breakpoint
CREATE INDEX "catalogApprovalRequest_createdAt_idx" ON "catalog_approval_request" USING btree ("createdAt");--> statement-breakpoint
CREATE UNIQUE INDEX "catalog_variant_global_sku_unique" ON "catalog_variant" USING btree ("global_sku");--> statement-breakpoint
CREATE UNIQUE INDEX "catalog_variant_sku_unique" ON "catalog_variant" USING btree ("sku");--> statement-breakpoint
CREATE UNIQUE INDEX "catalog_variant_branded_identity_unique" ON "catalog_variant" USING btree ("core_product_id","brand_id","variant_option_id") WHERE "catalog_variant"."brand_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "catalog_variant_unbranded_identity_unique" ON "catalog_variant" USING btree ("core_product_id","variant_option_id") WHERE "catalog_variant"."brand_id" IS NULL;--> statement-breakpoint
CREATE INDEX "catalog_variant_core_product_idx" ON "catalog_variant" USING btree ("core_product_id");--> statement-breakpoint
CREATE INDEX "catalog_variant_variant_option_idx" ON "catalog_variant" USING btree ("variant_option_id");--> statement-breakpoint
CREATE UNIQUE INDEX "category_type_sku_code_unique" ON "category" USING btree ("type_id","sku_code");--> statement-breakpoint
CREATE UNIQUE INDEX "sub_category_category_sku_code_unique" ON "sub_category" USING btree ("category_id","sku_code");--> statement-breakpoint
CREATE UNIQUE INDEX "checkoutPromotion_owner_code_unique" ON "checkout_promotion" USING btree ("owner_id","code");--> statement-breakpoint
CREATE INDEX "checkoutPromotion_owner_active_idx" ON "checkout_promotion" USING btree ("owner_id","is_active");--> statement-breakpoint
CREATE UNIQUE INDEX "checkoutPromotionRedemption_order_unique" ON "checkout_promotion_redemption" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "checkoutPromotionRedemption_promotion_idx" ON "checkout_promotion_redemption" USING btree ("promotion_id");--> statement-breakpoint
CREATE INDEX "checkoutPromotionRedemption_user_idx" ON "checkout_promotion_redemption" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "complaint_userId_idx" ON "complaint" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "complaint_orderId_idx" ON "complaint" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "complaint_status_idx" ON "complaint" USING btree ("status");--> statement-breakpoint
CREATE INDEX "complaint_type_idx" ON "complaint" USING btree ("type");--> statement-breakpoint
CREATE INDEX "complaint_priority_idx" ON "complaint" USING btree ("priority");--> statement-breakpoint
CREATE INDEX "complaint_complaintNumber_idx" ON "complaint" USING btree ("complaint_number");--> statement-breakpoint
CREATE INDEX "complaint_userType_idx" ON "complaint" USING btree ("user_type");--> statement-breakpoint
CREATE INDEX "complaint_assignedAdminId_idx" ON "complaint" USING btree ("assigned_admin_id");--> statement-breakpoint
CREATE INDEX "complaintActionLog_complaintId_idx" ON "complaint_action_log" USING btree ("complaint_id");--> statement-breakpoint
CREATE INDEX "complaintActionLog_performedBy_idx" ON "complaint_action_log" USING btree ("performed_by");--> statement-breakpoint
CREATE INDEX "complaintReply_complaintId_idx" ON "complaint_reply" USING btree ("complaint_id");--> statement-breakpoint
CREATE INDEX "complaintReply_userId_idx" ON "complaint_reply" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "consumer_price_log_variant_date_idx" ON "consumer_price_log" USING btree ("variant_price_id","created_at","id");--> statement-breakpoint
CREATE UNIQUE INDEX "shop_generation_template_owner_core_unique" ON "shop_product_generation_template" USING btree ("shop_id","core_product_id");--> statement-breakpoint
CREATE UNIQUE INDEX "warehouse_generation_template_owner_core_unique" ON "warehouse_product_generation_template" USING btree ("warehouse_id","core_product_id");--> statement-breakpoint
CREATE INDEX "customer_assignment_warehouse_idx" ON "customer_assignment" USING btree ("warehouse_id");--> statement-breakpoint
CREATE INDEX "customer_assignment_customer_idx" ON "customer_assignment" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "customer_assignment_salesman_idx" ON "customer_assignment" USING btree ("salesman_id");--> statement-breakpoint
CREATE INDEX "damageEntry_shopId_idx" ON "damage_entry" USING btree ("shop_id");--> statement-breakpoint
CREATE INDEX "damageEntry_status_idx" ON "damage_entry" USING btree ("status");--> statement-breakpoint
CREATE INDEX "damageEntry_entryDate_idx" ON "damage_entry" USING btree ("entry_date");--> statement-breakpoint
CREATE INDEX "damageEntry_entryNo_idx" ON "damage_entry" USING btree ("entry_no");--> statement-breakpoint
CREATE INDEX "damageItem_entryId_idx" ON "damage_entry_item" USING btree ("damage_entry_id");--> statement-breakpoint
CREATE INDEX "damageItem_variantId_idx" ON "damage_entry_item" USING btree ("variant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "dayClose_owner_date_unique" ON "day_close" USING btree ("owner_id","owner_type","business_date");--> statement-breakpoint
CREATE INDEX "deliveryArea_warehouseId_idx" ON "delivery_area" USING btree ("warehouse_id");--> statement-breakpoint
CREATE INDEX "deliveryArea_slug_idx" ON "delivery_area" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "deliverySchedule_areaId_idx" ON "delivery_schedule" USING btree ("area_id");--> statement-breakpoint
CREATE INDEX "deliverySchedule_warehouseId_idx" ON "delivery_schedule" USING btree ("warehouse_id");--> statement-breakpoint
CREATE INDEX "deliverySchedule_dayOfWeek_idx" ON "delivery_schedule" USING btree ("day_of_week");--> statement-breakpoint
CREATE INDEX "deliveryKpi_deliverymanId_idx" ON "delivery_kpi" USING btree ("deliveryman_id");--> statement-breakpoint
CREATE INDEX "deliveryKpi_date_idx" ON "delivery_kpi" USING btree ("date");--> statement-breakpoint
CREATE INDEX "locationPing_groupId_idx" ON "delivery_location_ping" USING btree ("group_id");--> statement-breakpoint
CREATE INDEX "locationPing_deliverymanId_idx" ON "delivery_location_ping" USING btree ("deliveryman_id");--> statement-breakpoint
CREATE INDEX "locationPing_createdAt_idx" ON "delivery_location_ping" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "deliveryGroup_deliverymanId_idx" ON "delivery_group" USING btree ("deliveryman_id");--> statement-breakpoint
CREATE INDEX "deliveryGroup_warehouseId_idx" ON "delivery_group" USING btree ("warehouse_id");--> statement-breakpoint
CREATE INDEX "deliveryGroup_shopId_idx" ON "delivery_group" USING btree ("shop_id");--> statement-breakpoint
CREATE INDEX "deliveryGroup_status_idx" ON "delivery_group" USING btree ("status");--> statement-breakpoint
CREATE INDEX "deliveryGroupInvoice_groupId_idx" ON "delivery_group_invoice" USING btree ("group_id");--> statement-breakpoint
CREATE INDEX "deliveryGroupInvoice_invoiceId_idx" ON "delivery_group_invoice" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "deliveryGroupInvoice_status_idx" ON "delivery_group_invoice" USING btree ("status");--> statement-breakpoint
CREATE INDEX "emptyPack_dgiId_idx" ON "empty_pack" USING btree ("delivery_group_invoice_id");--> statement-breakpoint
CREATE INDEX "emptyPack_shopId_idx" ON "empty_pack" USING btree ("shop_id");--> statement-breakpoint
CREATE INDEX "emptyPack_invoiceId_idx" ON "empty_pack" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "emptyPack_orderItemId_idx" ON "empty_pack" USING btree ("order_item_id");--> statement-breakpoint
CREATE UNIQUE INDEX "emptyPack_invoiceOrderItem_unique" ON "empty_pack" USING btree ("invoice_id","order_item_id") WHERE "empty_pack"."order_item_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "emptyPack_status_idx" ON "empty_pack" USING btree ("status");--> statement-breakpoint
CREATE INDEX "emptyPackMovement_owner_idx" ON "empty_pack_movement" USING btree ("owner_type","owner_id");--> statement-breakpoint
CREATE INDEX "emptyPackMovement_variant_idx" ON "empty_pack_movement" USING btree ("variant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "emptyPackMovement_sourceKey_unique" ON "empty_pack_movement" USING btree ("source_key");--> statement-breakpoint
CREATE UNIQUE INDEX "emptyPackStock_ownerVariant_unique" ON "empty_pack_stock" USING btree ("owner_type","owner_id","variant_id");--> statement-breakpoint
CREATE INDEX "emptyPackStock_owner_idx" ON "empty_pack_stock" USING btree ("owner_type","owner_id");--> statement-breakpoint
CREATE INDEX "estimate_customerId_idx" ON "estimate" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "estimate_salesmanId_idx" ON "estimate" USING btree ("salesman_id");--> statement-breakpoint
CREATE INDEX "estimate_warehouseId_idx" ON "estimate" USING btree ("warehouse_id");--> statement-breakpoint
CREATE INDEX "estimate_status_idx" ON "estimate" USING btree ("status");--> statement-breakpoint
CREATE INDEX "estimate_estimateNumber_idx" ON "estimate" USING btree ("estimate_number");--> statement-breakpoint
CREATE INDEX "estimateItem_estimateId_idx" ON "estimate_item" USING btree ("estimate_id");--> statement-breakpoint
CREATE INDEX "estimateItem_productId_idx" ON "estimate_item" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "estimateItem_variantId_idx" ON "estimate_item" USING btree ("variant_id");--> statement-breakpoint
CREATE INDEX "expenseCategory_ownerId_idx" ON "expense_category" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "expenseCategory_slug_idx" ON "expense_category" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "expense_ownerId_idx" ON "expense" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "expense_categoryId_idx" ON "expense" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "expense_paymentDate_idx" ON "expense" USING btree ("payment_date");--> statement-breakpoint
CREATE INDEX "expense_ownerType_idx" ON "expense" USING btree ("owner_type");--> statement-breakpoint
CREATE UNIQUE INDEX "financeAccount_owner_code_unique" ON "finance_account" USING btree ("owner_id","owner_type","code");--> statement-breakpoint
CREATE INDEX "financeAccount_category_idx" ON "finance_account" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "financeAccount_accountType_idx" ON "finance_account" USING btree ("account_type");--> statement-breakpoint
CREATE INDEX "financeAccount_owner_idx" ON "finance_account" USING btree ("owner_id","owner_type");--> statement-breakpoint
CREATE INDEX "financeAccount_balanceSheetLine_idx" ON "finance_account" USING btree ("balance_sheet_line");--> statement-breakpoint
CREATE INDEX "financeAccount_profitLossLine_idx" ON "finance_account" USING btree ("profit_and_loss_line");--> statement-breakpoint
CREATE UNIQUE INDEX "financeCategory_owner_code_unique" ON "finance_category" USING btree ("owner_id","owner_type","code");--> statement-breakpoint
CREATE INDEX "financeCategory_accountType_idx" ON "finance_category" USING btree ("account_type");--> statement-breakpoint
CREATE INDEX "financeCategory_owner_idx" ON "finance_category" USING btree ("owner_id","owner_type");--> statement-breakpoint
CREATE UNIQUE INDEX "financePaymentAccount_owner_code_unique" ON "finance_payment_account" USING btree ("owner_id","owner_type","code");--> statement-breakpoint
CREATE INDEX "financePaymentAccount_owner_idx" ON "finance_payment_account" USING btree ("owner_id","owner_type");--> statement-breakpoint
CREATE INDEX "financePaymentAccount_financeAccount_idx" ON "finance_payment_account" USING btree ("finance_account_id");--> statement-breakpoint
CREATE INDEX "financialLedger_ownerId_idx" ON "financial_ledger" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "financialLedger_ownerType_idx" ON "financial_ledger" USING btree ("owner_type");--> statement-breakpoint
CREATE INDEX "financialLedger_entryType_idx" ON "financial_ledger" USING btree ("entry_type");--> statement-breakpoint
CREATE INDEX "financialLedger_createdAt_idx" ON "financial_ledger" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "financialLedger_ref_idx" ON "financial_ledger" USING btree ("reference_type","reference_id");--> statement-breakpoint
CREATE INDEX "inventory_owner_idx" ON "inventory" USING btree ("owner_type","owner_id");--> statement-breakpoint
CREATE INDEX "inventory_variant_idx" ON "inventory" USING btree ("variant_id");--> statement-breakpoint
CREATE INDEX "inventory_owner_variant_idx" ON "inventory" USING btree ("owner_type","owner_id","variant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "inventory_owner_variant_unique" ON "inventory" USING btree ("owner_type","owner_id","variant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "inventoryMovement_owner_idempotency_unique" ON "inventory_movement" USING btree ("owner_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "inventoryMovement_owner_variant_idx" ON "inventory_movement" USING btree ("owner_type","owner_id","variant_id","occurred_at");--> statement-breakpoint
CREATE INDEX "inventoryMovement_order_idx" ON "inventory_movement" USING btree ("order_id","occurred_at");--> statement-breakpoint
CREATE INDEX "inventoryMovement_purchase_idx" ON "inventory_movement" USING btree ("purchase_id","occurred_at");--> statement-breakpoint
CREATE INDEX "inventoryMovement_owner_expiry_idx" ON "inventory_movement" USING btree ("owner_type","owner_id","expiry_date");--> statement-breakpoint
CREATE INDEX "invite_inviter_idx" ON "invite" USING btree ("inviter_user_id");--> statement-breakpoint
CREATE INDEX "invite_invited_phone_idx" ON "invite" USING btree ("invited_phone");--> statement-breakpoint
CREATE INDEX "invite_status_idx" ON "invite" USING btree ("status");--> statement-breakpoint
CREATE INDEX "invoice_orderId_idx" ON "invoice" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "invoice_customerId_idx" ON "invoice" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "invoice_deliveryStatus_idx" ON "invoice" USING btree ("delivery_status");--> statement-breakpoint
CREATE INDEX "invoice_invoiceNumber_idx" ON "invoice" USING btree ("invoice_number");--> statement-breakpoint
CREATE INDEX "invoice_parentInvoiceId_idx" ON "invoice" USING btree ("parent_invoice_id");--> statement-breakpoint
CREATE INDEX "invoice_deliverymanId_idx" ON "invoice" USING btree ("deliveryman_id");--> statement-breakpoint
CREATE INDEX "invoiceItem_invoiceId_idx" ON "invoice_item" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "invoiceItem_orderItemId_idx" ON "invoice_item" USING btree ("order_item_id");--> statement-breakpoint
CREATE INDEX "invoiceItem_productId_idx" ON "invoice_item" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "itemRequest_customerId_idx" ON "item_request" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "itemRequest_status_idx" ON "item_request" USING btree ("status");--> statement-breakpoint
CREATE INDEX "itemRequest_requestNumber_idx" ON "item_request" USING btree ("request_number");--> statement-breakpoint
CREATE INDEX "itemRequest_processedById_idx" ON "item_request" USING btree ("processed_by_id");--> statement-breakpoint
CREATE UNIQUE INDEX "journalEntry_owner_number_unique" ON "journal_entry" USING btree ("owner_id","owner_type","journal_number");--> statement-breakpoint
CREATE INDEX "journalEntry_owner_idx" ON "journal_entry" USING btree ("owner_id","owner_type");--> statement-breakpoint
CREATE INDEX "journalEntry_transactionDate_idx" ON "journal_entry" USING btree ("transaction_date");--> statement-breakpoint
CREATE INDEX "journalEntry_transactionType_idx" ON "journal_entry" USING btree ("transaction_type");--> statement-breakpoint
CREATE INDEX "journalEntry_source_idx" ON "journal_entry" USING btree ("source_type","source_id");--> statement-breakpoint
CREATE INDEX "journalEntry_status_idx" ON "journal_entry" USING btree ("status");--> statement-breakpoint
CREATE INDEX "journalLine_entry_idx" ON "journal_line" USING btree ("journal_entry_id");--> statement-breakpoint
CREATE INDEX "journalLine_account_idx" ON "journal_line" USING btree ("finance_account_id");--> statement-breakpoint
CREATE INDEX "journalLine_accountCode_idx" ON "journal_line" USING btree ("account_code");--> statement-breakpoint
CREATE INDEX "journalLine_accountType_idx" ON "journal_line" USING btree ("account_type");--> statement-breakpoint
CREATE INDEX "kyc_verification_user_id_idx" ON "kyc_verification" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "kyc_verification_status_idx" ON "kyc_verification" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "retailer_subscription_current_shop_unique" ON "retailer_subscription" USING btree ("shop_id") WHERE "retailer_subscription"."is_current";--> statement-breakpoint
CREATE INDEX "retailer_subscription_shop_idx" ON "retailer_subscription" USING btree ("shop_id");--> statement-breakpoint
CREATE UNIQUE INDEX "retailer_subscription_plan_active_duration_unique" ON "retailer_subscription_plan" USING btree (coalesce("duration_months", 0)) WHERE "retailer_subscription_plan"."active";--> statement-breakpoint
CREATE UNIQUE INDEX "retailer_subscription_purchase_key_unique" ON "retailer_subscription_purchase" USING btree ("shop_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "retailer_subscription_purchase_shop_idx" ON "retailer_subscription_purchase" USING btree ("shop_id");--> statement-breakpoint
CREATE INDEX "marketing_material_type_idx" ON "marketing_material" USING btree ("type");--> statement-breakpoint
CREATE INDEX "marketing_material_status_idx" ON "marketing_material" USING btree ("status");--> statement-breakpoint
CREATE INDEX "marketing_material_category_idx" ON "marketing_material" USING btree ("category");--> statement-breakpoint
CREATE INDEX "mmr_material_id_idx" ON "marketing_material_request" USING btree ("material_id");--> statement-breakpoint
CREATE INDEX "mmr_requested_by_idx" ON "marketing_material_request" USING btree ("requested_by_user_id");--> statement-breakpoint
CREATE INDEX "mmr_status_idx" ON "marketing_material_request" USING btree ("status");--> statement-breakpoint
CREATE INDEX "mmr_user_type_idx" ON "marketing_material_request" USING btree ("user_type");--> statement-breakpoint
CREATE INDEX "mmr_request_number_idx" ON "marketing_material_request" USING btree ("request_number");--> statement-breakpoint
CREATE UNIQUE INDEX "offer_template_code_unique" ON "offer_template" USING btree ("code");--> statement-breakpoint
CREATE INDEX "openOrderBid_subOrder_idx" ON "open_order_bid" USING btree ("sub_order_id");--> statement-breakpoint
CREATE INDEX "openOrderBid_shop_idx" ON "open_order_bid" USING btree ("shop_id");--> statement-breakpoint
CREATE INDEX "openOrderBid_status_idx" ON "open_order_bid" USING btree ("status");--> statement-breakpoint
CREATE INDEX "openOrderBid_subOrder_shop_idx" ON "open_order_bid" USING btree ("sub_order_id","shop_id");--> statement-breakpoint
CREATE INDEX "openOrderBidItem_bid_idx" ON "open_order_bid_item" USING btree ("bid_id");--> statement-breakpoint
CREATE INDEX "openOrderBidItem_orderItem_idx" ON "open_order_bid_item" USING btree ("order_item_id");--> statement-breakpoint
CREATE INDEX "openOrderBidItem_inventory_idx" ON "open_order_bid_item" USING btree ("inventory_id");--> statement-breakpoint
CREATE INDEX "order_userId_idx" ON "order" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "order_status_idx" ON "order" USING btree ("status");--> statement-breakpoint
CREATE INDEX "order_orderNumber_idx" ON "order" USING btree ("order_number");--> statement-breakpoint
CREATE INDEX "order_orderType_idx" ON "order" USING btree ("order_type");--> statement-breakpoint
CREATE INDEX "order_orderSource_idx" ON "order" USING btree ("order_source");--> statement-breakpoint
CREATE INDEX "order_shopId_idx" ON "order" USING btree ("shop_id");--> statement-breakpoint
CREATE INDEX "order_openOrder_deadlines_idx" ON "order" USING btree ("is_open_order","status","broadcast_expires_at","selection_expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "order_checkout_idempotency_unique" ON "order" USING btree ("checkout_idempotency_key") WHERE "order"."checkout_idempotency_key" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "orderItem_orderId_idx" ON "order_item" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "orderItem_productId_idx" ON "order_item" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "orderItem_variantId_idx" ON "order_item" USING btree ("variant_id");--> statement-breakpoint
CREATE INDEX "orderItem_catalogVariantId_idx" ON "order_item" USING btree ("catalog_variant_id");--> statement-breakpoint
CREATE INDEX "orderReturn_orderId_idx" ON "order_return" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "orderReturn_invoiceId_idx" ON "order_return" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "orderReturn_userId_idx" ON "order_return" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "orderReturn_status_idx" ON "order_return" USING btree ("status");--> statement-breakpoint
CREATE INDEX "orderReturn_processedBy_idx" ON "order_return" USING btree ("processed_by");--> statement-breakpoint
CREATE INDEX "orderReturn_requestedByBuyer_idx" ON "order_return" USING btree ("requested_by_buyer");--> statement-breakpoint
CREATE INDEX "payee_addedBy_idx" ON "payee" USING btree ("added_by");--> statement-breakpoint
CREATE INDEX "payment_orderId_idx" ON "payment" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "payment_purchaseId_idx" ON "payment" USING btree ("purchase_id");--> statement-breakpoint
CREATE INDEX "payment_purchasePurpose_idx" ON "payment" USING btree ("purchase_purpose");--> statement-breakpoint
CREATE INDEX "payment_paymentAccount_idx" ON "payment" USING btree ("payment_account_id");--> statement-breakpoint
CREATE INDEX "payment_billNo_idx" ON "payment" USING btree ("bill_no");--> statement-breakpoint
CREATE UNIQUE INDEX "payment_idempotencyKey_unique" ON "payment" USING btree ("idempotency_key");--> statement-breakpoint
CREATE UNIQUE INDEX "paymentAllocation_payment_invoice_unique" ON "payment_allocation" USING btree ("payment_id","invoice_id");--> statement-breakpoint
CREATE INDEX "paymentAllocation_invoice_idx" ON "payment_allocation" USING btree ("invoice_id");--> statement-breakpoint
CREATE UNIQUE INDEX "product_core_brand_admin_unique" ON "product" USING btree ("core_product_id","brand_id") WHERE "product"."creator_source" = 'admin' AND "product"."core_product_id" IS NOT NULL AND "product"."brand_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "product_core_brand_warehouse_unique" ON "product" USING btree ("created_by_id","core_product_id","brand_id") WHERE "product"."creator_source" = 'warehouse' AND "product"."created_by_id" IS NOT NULL AND "product"."core_product_id" IS NOT NULL AND "product"."brand_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "product_core_brand_shop_unique" ON "product" USING btree ("created_by_id","core_product_id","brand_id") WHERE "product"."creator_source" = 'shop' AND "product"."created_by_id" IS NOT NULL AND "product"."core_product_id" IS NOT NULL AND "product"."brand_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "product_catalog_code_idx" ON "product" USING btree ("catalog_code");--> statement-breakpoint
CREATE INDEX "product_creator_scope_idx" ON "product" USING btree ("creator_source","created_by_id");--> statement-breakpoint
CREATE INDEX "product_derived_from_idx" ON "product" USING btree ("derived_from_product_id");--> statement-breakpoint
CREATE UNIQUE INDEX "product_brand_product_brand_unique" ON "product_brand" USING btree ("product_id","brand_id");--> statement-breakpoint
CREATE INDEX "packRule_product_idx" ON "product_pack_rule" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "packRule_owner_idx" ON "product_pack_rule" USING btree ("owner_type","owner_id");--> statement-breakpoint
CREATE INDEX "packRule_product_owner_idx" ON "product_pack_rule" USING btree ("product_id","owner_type","owner_id");--> statement-breakpoint
CREATE INDEX "purchase_warehouseId_idx" ON "purchase" USING btree ("warehouse_id");--> statement-breakpoint
CREATE INDEX "purchase_supplierId_idx" ON "purchase" USING btree ("supplier_id");--> statement-breakpoint
CREATE INDEX "purchase_status_idx" ON "purchase" USING btree ("status");--> statement-breakpoint
CREATE INDEX "purchase_paymentStatus_idx" ON "purchase" USING btree ("payment_status");--> statement-breakpoint
CREATE INDEX "purchase_verificationStatus_idx" ON "purchase" USING btree ("verification_status");--> statement-breakpoint
CREATE UNIQUE INDEX "purchase_owner_idempotency_unique" ON "purchase" USING btree ("warehouse_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "purchaseItem_purchaseId_idx" ON "purchase_item" USING btree ("purchase_id");--> statement-breakpoint
CREATE INDEX "purchaseItem_variantId_idx" ON "purchase_item" USING btree ("variant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "purchaseEvent_owner_idempotency_unique" ON "purchase_event" USING btree ("owner_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "purchaseEvent_order_idx" ON "purchase_event" USING btree ("order_id","occurred_at");--> statement-breakpoint
CREATE INDEX "purchaseEvent_purchase_idx" ON "purchase_event" USING btree ("purchase_id","occurred_at");--> statement-breakpoint
CREATE INDEX "purchaseEvent_owner_idx" ON "purchase_event" USING btree ("owner_id","occurred_at");--> statement-breakpoint
CREATE INDEX "purchaseEvent_category_idx" ON "purchase_event" USING btree ("category","event_type");--> statement-breakpoint
CREATE UNIQUE INDEX "retailer_offer_code_unique" ON "retailer_offer" USING btree ("code");--> statement-breakpoint
CREATE INDEX "retailer_offer_shop_status_idx" ON "retailer_offer" USING btree ("shop_id","status");--> statement-breakpoint
CREATE INDEX "retailer_offer_shop_validity_idx" ON "retailer_offer" USING btree ("shop_id","start_date","end_date");--> statement-breakpoint
CREATE INDEX "retailer_offer_template_idx" ON "retailer_offer" USING btree ("template_id");--> statement-breakpoint
CREATE INDEX "retailer_offer_variant_idx" ON "retailer_offer" USING btree ("variant_id");--> statement-breakpoint
CREATE INDEX "retailer_offer_application_offer_idx" ON "retailer_offer_application" USING btree ("retailer_offer_id");--> statement-breakpoint
CREATE INDEX "retailer_offer_application_shop_idx" ON "retailer_offer_application" USING btree ("shop_id");--> statement-breakpoint
CREATE INDEX "retailer_offer_application_customer_idx" ON "retailer_offer_application" USING btree ("retailer_offer_id","customer_key");--> statement-breakpoint
CREATE UNIQUE INDEX "retailer_offer_application_pos_unique" ON "retailer_offer_application" USING btree ("retailer_offer_id","pos_sale_id") WHERE "retailer_offer_application"."pos_sale_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "retailer_offer_application_order_unique" ON "retailer_offer_application" USING btree ("retailer_offer_id","order_id") WHERE "retailer_offer_application"."order_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "review_productId_idx" ON "product_review" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "review_userId_idx" ON "product_review" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "reward_user_idx" ON "reward" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "reward_invite_idx" ON "reward" USING btree ("invite_id");--> statement-breakpoint
CREATE INDEX "reward_status_idx" ON "reward" USING btree ("status");--> statement-breakpoint
CREATE INDEX "modelProduct_model_idx" ON "sales_model_product" USING btree ("sales_model_id");--> statement-breakpoint
CREATE INDEX "modelProduct_product_idx" ON "sales_model_product" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "shopModel_shop_idx" ON "shop_model_assignment" USING btree ("shop_owner_id");--> statement-breakpoint
CREATE INDEX "shopModel_model_idx" ON "shop_model_assignment" USING btree ("sales_model_id");--> statement-breakpoint
CREATE INDEX "salesman_area_assignment_warehouse_idx" ON "salesman_area_assignment" USING btree ("warehouse_id");--> statement-breakpoint
CREATE INDEX "salesman_area_assignment_area_idx" ON "salesman_area_assignment" USING btree ("area_id");--> statement-breakpoint
CREATE INDEX "seller_application_userId_idx" ON "seller_application" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "seller_application_status_idx" ON "seller_application" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "seller_application_number_idx" ON "seller_application" USING btree ("application_number");--> statement-breakpoint
CREATE INDEX "sca_shopId_idx" ON "shop_category_assignment" USING btree ("shop_id");--> statement-breakpoint
CREATE INDEX "sca_categoryId_idx" ON "shop_category_assignment" USING btree ("category_id");--> statement-breakpoint
CREATE UNIQUE INDEX "sca_unique_idx" ON "shop_category_assignment" USING btree ("shop_id","category_id","subcategory_id");--> statement-breakpoint
CREATE INDEX "shopFollower_shopId_idx" ON "shop_follower" USING btree ("shop_id");--> statement-breakpoint
CREATE INDEX "shopFollower_consumerId_idx" ON "shop_follower" USING btree ("consumer_id");--> statement-breakpoint
CREATE INDEX "warehouseFollower_warehouseId_idx" ON "warehouse_follower" USING btree ("warehouse_id");--> statement-breakpoint
CREATE INDEX "shopPermissionAudit_shop_created_idx" ON "shop_permission_audit" USING btree ("shop_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "shopRole_shop_name_unique" ON "shop_role" USING btree ("shop_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "shopRole_shop_legacy_function_unique" ON "shop_role" USING btree ("shop_id","legacy_function") WHERE "shop_role"."legacy_function" is not null;--> statement-breakpoint
CREATE INDEX "shopRole_shop_idx" ON "shop_role" USING btree ("shop_id");--> statement-breakpoint
CREATE INDEX "shopRolePermission_role_idx" ON "shop_role_permission" USING btree ("role_id");--> statement-breakpoint
CREATE INDEX "shopUserRole_shop_idx" ON "shop_user_role" USING btree ("shop_id");--> statement-breakpoint
CREATE INDEX "shopUserRole_role_idx" ON "shop_user_role" USING btree ("role_id");--> statement-breakpoint
CREATE UNIQUE INDEX "swc_shop_warehouse_idx" ON "shop_warehouse_connection" USING btree ("shop_id","warehouse_id");--> statement-breakpoint
CREATE INDEX "swc_shopId_idx" ON "shop_warehouse_connection" USING btree ("shop_id");--> statement-breakpoint
CREATE INDEX "swc_warehouseId_idx" ON "shop_warehouse_connection" USING btree ("warehouse_id");--> statement-breakpoint
CREATE INDEX "swc_status_idx" ON "shop_warehouse_connection" USING btree ("status");--> statement-breakpoint
CREATE INDEX "stockAdj_warehouseId_idx" ON "stock_adjustment" USING btree ("warehouse_id");--> statement-breakpoint
CREATE INDEX "stockAdj_status_idx" ON "stock_adjustment" USING btree ("status");--> statement-breakpoint
CREATE INDEX "stockAdj_adjustmentDate_idx" ON "stock_adjustment" USING btree ("adjustment_date");--> statement-breakpoint
CREATE INDEX "stockAdj_adjustmentNo_idx" ON "stock_adjustment" USING btree ("adjustment_no");--> statement-breakpoint
CREATE INDEX "stockAdjItem_adjustmentId_idx" ON "stock_adjustment_item" USING btree ("adjustment_id");--> statement-breakpoint
CREATE INDEX "stockAdjItem_variantId_idx" ON "stock_adjustment_item" USING btree ("variant_id");--> statement-breakpoint
CREATE INDEX "stockEntry_warehouseId_idx" ON "stock_entry" USING btree ("warehouse_id");--> statement-breakpoint
CREATE INDEX "stockEntry_variantId_idx" ON "stock_entry" USING btree ("variant_id");--> statement-breakpoint
CREATE INDEX "stockEntry_supplierId_idx" ON "stock_entry" USING btree ("supplier_id");--> statement-breakpoint
CREATE INDEX "stockEntry_receiptId_idx" ON "stock_entry" USING btree ("receipt_id");--> statement-breakpoint
CREATE UNIQUE INDEX "stockReceipt_receiptNo_unique" ON "stock_receipt" USING btree ("receipt_no");--> statement-breakpoint
CREATE UNIQUE INDEX "stockReceipt_warehouse_idempotency_unique" ON "stock_receipt" USING btree ("warehouse_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "stockReceipt_warehouseId_idx" ON "stock_receipt" USING btree ("warehouse_id");--> statement-breakpoint
CREATE INDEX "stockReceipt_supplierId_idx" ON "stock_receipt" USING btree ("supplier_id");--> statement-breakpoint
CREATE INDEX "store_item_request_shop_idx" ON "store_item_request" USING btree ("shop_id");--> statement-breakpoint
CREATE INDEX "store_item_request_customer_idx" ON "store_item_request" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "supplier_addedBy_idx" ON "supplier" USING btree ("added_by");--> statement-breakpoint
CREATE INDEX "supplier_categoryId_idx" ON "supplier" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "supportTicket_customerId_idx" ON "support_ticket" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "supportTicket_status_idx" ON "support_ticket" USING btree ("status");--> statement-breakpoint
CREATE INDEX "supportTicket_ticketNumber_idx" ON "support_ticket" USING btree ("ticket_number");--> statement-breakpoint
CREATE INDEX "supportTicket_category_idx" ON "support_ticket" USING btree ("category");--> statement-breakpoint
CREATE INDEX "supportTicket_userType_idx" ON "support_ticket" USING btree ("user_type");--> statement-breakpoint
CREATE INDEX "supportTicket_priority_idx" ON "support_ticket" USING btree ("priority");--> statement-breakpoint
CREATE INDEX "supportTicket_assignedToId_idx" ON "support_ticket" USING btree ("assigned_to_id");--> statement-breakpoint
CREATE INDEX "supportTicket_currentLevel_idx" ON "support_ticket" USING btree ("current_level");--> statement-breakpoint
CREATE INDEX "supportTicketAttachment_ticketId_idx" ON "support_ticket_attachment" USING btree ("ticket_id");--> statement-breakpoint
CREATE INDEX "supportTicketNote_ticketId_idx" ON "support_ticket_note" USING btree ("ticket_id");--> statement-breakpoint
CREATE INDEX "supportTicketReply_ticketId_idx" ON "support_ticket_reply" USING btree ("ticket_id");--> statement-breakpoint
CREATE INDEX "supportTicketReply_userId_idx" ON "support_ticket_reply" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tolet_booking_request_public_number_unique" ON "tolet_booking_request" USING btree ("public_number");--> statement-breakpoint
CREATE UNIQUE INDEX "tolet_booking_request_requester_idempotency_unique" ON "tolet_booking_request" USING btree ("requester_user_id","idempotency_key");--> statement-breakpoint
CREATE UNIQUE INDEX "tolet_booking_request_pending_requester_listing_unique" ON "tolet_booking_request" USING btree ("requester_user_id","listing_id") WHERE "tolet_booking_request"."status" = 'pending';--> statement-breakpoint
CREATE UNIQUE INDEX "tolet_booking_request_accepted_listing_unique" ON "tolet_booking_request" USING btree ("listing_id") WHERE "tolet_booking_request"."status" = 'accepted';--> statement-breakpoint
CREATE INDEX "tolet_booking_request_requester_status_idx" ON "tolet_booking_request" USING btree ("requester_user_id","status");--> statement-breakpoint
CREATE INDEX "tolet_booking_request_listing_status_idx" ON "tolet_booking_request" USING btree ("listing_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "tolet_property_public_number_unique" ON "tolet_property" USING btree ("public_number");--> statement-breakpoint
CREATE UNIQUE INDEX "tolet_property_qr_token_unique" ON "tolet_property" USING btree ("qr_token");--> statement-breakpoint
CREATE INDEX "tolet_property_owner_user_id_idx" ON "tolet_property" USING btree ("owner_user_id");--> statement-breakpoint
CREATE INDEX "tolet_property_status_idx" ON "tolet_property" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "tolet_unit_public_number_unique" ON "tolet_unit" USING btree ("public_number");--> statement-breakpoint
CREATE UNIQUE INDEX "tolet_unit_property_name_unique" ON "tolet_unit" USING btree ("property_id","name");--> statement-breakpoint
CREATE INDEX "tolet_unit_property_id_idx" ON "tolet_unit" USING btree ("property_id");--> statement-breakpoint
CREATE INDEX "tolet_unit_status_idx" ON "tolet_unit" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "tolet_unit_listing_public_number_unique" ON "tolet_unit_listing" USING btree ("public_number");--> statement-breakpoint
CREATE UNIQUE INDEX "tolet_unit_listing_open_unit_unique" ON "tolet_unit_listing" USING btree ("unit_id") WHERE "tolet_unit_listing"."status" in ('draft', 'active', 'paused');--> statement-breakpoint
CREATE INDEX "tolet_unit_listing_unit_id_idx" ON "tolet_unit_listing" USING btree ("unit_id");--> statement-breakpoint
CREATE INDEX "tolet_unit_listing_discovery_idx" ON "tolet_unit_listing" USING btree ("status","visibility","published_at");--> statement-breakpoint
CREATE UNIQUE INDEX "tolet_alert_notification_user_listing_unique" ON "tolet_alert_notification" USING btree ("user_id","listing_id");--> statement-breakpoint
CREATE INDEX "tolet_alert_notification_user_created_idx" ON "tolet_alert_notification" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "tolet_rent_payment_contract_cycle_unique" ON "tolet_rent_payment" USING btree ("contract_id","cycle_month");--> statement-breakpoint
CREATE INDEX "tolet_rent_payment_contract_status_idx" ON "tolet_rent_payment" USING btree ("contract_id","status");--> statement-breakpoint
CREATE INDEX "tolet_rental_alert_user_status_idx" ON "tolet_rental_alert" USING btree ("user_id","status");--> statement-breakpoint
CREATE INDEX "tolet_rental_comment_contract_created_idx" ON "tolet_rental_comment" USING btree ("contract_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "tolet_rental_contract_public_number_unique" ON "tolet_rental_contract" USING btree ("public_number");--> statement-breakpoint
CREATE UNIQUE INDEX "tolet_rental_contract_booking_unique" ON "tolet_rental_contract" USING btree ("booking_request_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tolet_rental_contract_current_unit_unique" ON "tolet_rental_contract" USING btree ("unit_id") WHERE "tolet_rental_contract"."status" IN ('active', 'leaving');--> statement-breakpoint
CREATE INDEX "tolet_rental_contract_owner_status_idx" ON "tolet_rental_contract" USING btree ("owner_user_id","status");--> statement-breakpoint
CREATE INDEX "tolet_rental_contract_tenant_status_idx" ON "tolet_rental_contract" USING btree ("tenant_user_id","status");--> statement-breakpoint
CREATE INDEX "conversionMap_from_idx" ON "variant_conversion_map" USING btree ("from_variant_id");--> statement-breakpoint
CREATE INDEX "conversionMap_to_idx" ON "variant_conversion_map" USING btree ("to_variant_id");--> statement-breakpoint
CREATE INDEX "wallet_user_idx" ON "wallet" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "warehouse_application_userId_idx" ON "warehouse_application" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "warehouse_application_status_idx" ON "warehouse_application" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "warehouse_application_number_idx" ON "warehouse_application" USING btree ("application_number");--> statement-breakpoint
CREATE INDEX "wca_warehouseId_idx" ON "warehouse_category_assignment" USING btree ("warehouse_id");--> statement-breakpoint
CREATE INDEX "wca_categoryId_idx" ON "warehouse_category_assignment" USING btree ("category_id");--> statement-breakpoint
CREATE UNIQUE INDEX "wca_unique_idx" ON "warehouse_category_assignment" USING btree ("warehouse_id","category_id","subcategory_id");--> statement-breakpoint
CREATE UNIQUE INDEX "warehouseDamage_entryNo_uq" ON "warehouse_damage_entry" USING btree ("entry_no");--> statement-breakpoint
CREATE UNIQUE INDEX "warehouseDamage_requestKey_uq" ON "warehouse_damage_entry" USING btree ("request_key");--> statement-breakpoint
CREATE INDEX "warehouseDamage_warehouseDate_idx" ON "warehouse_damage_entry" USING btree ("warehouse_id","entry_date");--> statement-breakpoint
CREATE INDEX "warehouseDamage_type_idx" ON "warehouse_damage_entry" USING btree ("damage_type");--> statement-breakpoint
CREATE INDEX "warehouseDamage_mode_idx" ON "warehouse_damage_entry" USING btree ("damage_mode");--> statement-breakpoint
CREATE INDEX "warehouseDamage_status_idx" ON "warehouse_damage_entry" USING btree ("status");--> statement-breakpoint
CREATE INDEX "warehouseDamageItem_entry_idx" ON "warehouse_damage_item" USING btree ("damage_entry_id");--> statement-breakpoint
CREATE INDEX "warehouseDamageItem_variant_idx" ON "warehouse_damage_item" USING btree ("variant_id");--> statement-breakpoint
CREATE INDEX "warehouseDamageItem_stockEntry_idx" ON "warehouse_damage_item" USING btree ("stock_entry_id");--> statement-breakpoint
CREATE INDEX "warehouseDamageItem_carton_idx" ON "warehouse_damage_item" USING btree ("carton_id");--> statement-breakpoint
CREATE UNIQUE INDEX "warehouseDamageMovement_entryItemKind_uq" ON "warehouse_damage_movement" USING btree ("damage_entry_id","damage_item_id","movement_kind");--> statement-breakpoint
CREATE INDEX "warehouseDamageMovement_warehouse_idx" ON "warehouse_damage_movement" USING btree ("warehouse_id");--> statement-breakpoint
CREATE INDEX "warehouseDamageMovement_inventory_idx" ON "warehouse_damage_movement" USING btree ("inventory_id");--> statement-breakpoint
CREATE INDEX "warehouseDueCollection_warehouseId_idx" ON "warehouse_due_collection" USING btree ("warehouse_id");--> statement-breakpoint
CREATE INDEX "warehouseDueCollection_invoiceId_idx" ON "warehouse_due_collection" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "warehousePosCart_warehouseId_idx" ON "warehouse_pos_cart" USING btree ("warehouse_id");--> statement-breakpoint
CREATE INDEX "warehousePosCart_shopId_idx" ON "warehouse_pos_cart" USING btree ("shop_id");--> statement-breakpoint
CREATE INDEX "warehousePosCart_customerId_idx" ON "warehouse_pos_cart" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "warehousePosCart_status_idx" ON "warehouse_pos_cart" USING btree ("status");--> statement-breakpoint
CREATE INDEX "warehousePosCustomer_warehouseId_idx" ON "warehouse_pos_customer" USING btree ("warehouse_id");--> statement-breakpoint
CREATE INDEX "warehousePosCustomer_shopId_idx" ON "warehouse_pos_customer" USING btree ("shop_id");--> statement-breakpoint
CREATE INDEX "warehousePosCustomer_phone_idx" ON "warehouse_pos_customer" USING btree ("phone");--> statement-breakpoint
CREATE INDEX "warehousePosCustomer_linkedUserId_idx" ON "warehouse_pos_customer" USING btree ("linked_user_id");--> statement-breakpoint
CREATE INDEX "warehousePosPayment_saleId_idx" ON "warehouse_pos_payment" USING btree ("sale_id");--> statement-breakpoint
CREATE INDEX "warehousePosPayment_method_idx" ON "warehouse_pos_payment" USING btree ("payment_method");--> statement-breakpoint
CREATE INDEX "warehousePosPayment_paymentAccountId_idx" ON "warehouse_pos_payment" USING btree ("payment_account_id");--> statement-breakpoint
CREATE UNIQUE INDEX "warehousePosPayment_idempotencyKey_unique" ON "warehouse_pos_payment" USING btree ("idempotency_key") WHERE "warehouse_pos_payment"."idempotency_key" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "warehousePosSale_warehouseId_idx" ON "warehouse_pos_sale" USING btree ("warehouse_id");--> statement-breakpoint
CREATE INDEX "warehousePosSale_shopId_idx" ON "warehouse_pos_sale" USING btree ("shop_id");--> statement-breakpoint
CREATE INDEX "warehousePosSale_customerId_idx" ON "warehouse_pos_sale" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "warehousePosSale_saleType_idx" ON "warehouse_pos_sale" USING btree ("sale_type");--> statement-breakpoint
CREATE INDEX "warehousePosSale_createdAt_idx" ON "warehouse_pos_sale" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "warehousePosSale_checkoutRequestId_unique" ON "warehouse_pos_sale" USING btree ("checkout_request_id") WHERE "warehouse_pos_sale"."checkout_request_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "warehousePosSaleItem_saleId_idx" ON "warehouse_pos_sale_item" USING btree ("sale_id");--> statement-breakpoint
CREATE INDEX "warehousePosSaleItem_variantId_idx" ON "warehouse_pos_sale_item" USING btree ("variant_id");--> statement-breakpoint
CREATE INDEX "warehouseStorageArea_warehouseId_idx" ON "warehouse_storage_area" USING btree ("warehouse_id");--> statement-breakpoint
CREATE UNIQUE INDEX "warehouse_variant_alias_scope_unique" ON "warehouse_variant_alias" USING btree ("warehouse_id","core_product_id","variant_option_id");--> statement-breakpoint
CREATE UNIQUE INDEX "wwc_buyer_supplier_idx" ON "warehouse_warehouse_connection" USING btree ("buyer_warehouse_id","supplier_warehouse_id");--> statement-breakpoint
CREATE INDEX "wwc_buyerWarehouseId_idx" ON "warehouse_warehouse_connection" USING btree ("buyer_warehouse_id");--> statement-breakpoint
CREATE INDEX "wwc_supplierWarehouseId_idx" ON "warehouse_warehouse_connection" USING btree ("supplier_warehouse_id");--> statement-breakpoint
CREATE INDEX "wwc_status_idx" ON "warehouse_warehouse_connection" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "owner_inventory_snapshot_owner_month_unique" ON "owner_inventory_snapshot" USING btree ("owner_type","owner_id","month");
--> statement-breakpoint

-- What src/schema does not describe: checks, special indexes, a view, triggers and
-- starting rows.
-- Checks
ALTER TABLE "checkout_promotion" ADD CONSTRAINT "checkoutPromotion_amounts_check"
  CHECK ("value" >= 0 AND "minimum_subtotal" >= 0 AND ("maximum_discount" IS NULL OR "maximum_discount" >= 0));
--> statement-breakpoint
ALTER TABLE "checkout_promotion" ADD CONSTRAINT "checkoutPromotion_usage_check"
  CHECK ("used_count" >= 0 AND ("usage_limit" IS NULL OR "usage_limit" >= 0));
--> statement-breakpoint
ALTER TABLE "payment_allocation" ADD CONSTRAINT "paymentAllocation_amount_check"
  CHECK ("amount" > 0);
--> statement-breakpoint
ALTER TABLE "checkout_promotion_redemption" ADD CONSTRAINT "checkoutPromotionRedemption_amount_check"
  CHECK ("discount_amount" >= 0);
--> statement-breakpoint
ALTER TABLE "checkout_setting" ADD CONSTRAINT "checkoutSetting_shippingFee_check"
  CHECK ("default_shipping_fee" >= 0);
--> statement-breakpoint
ALTER TABLE "checkout_setting" ADD CONSTRAINT "checkoutSetting_taxPercentage_check"
  CHECK ("tax_percentage" >= 0 AND "tax_percentage" <= 100);
--> statement-breakpoint
ALTER TABLE "checkout_setting" ADD CONSTRAINT "checkoutSetting_creditDays_check"
  CHECK ("wholesale_credit_days" >= 0);
--> statement-breakpoint
ALTER TABLE "checkout_setting" ADD CONSTRAINT "checkoutSetting_deliveryMode_check"
  CHECK ("allow_self_pickup" OR "allow_courier");
--> statement-breakpoint
ALTER TABLE "purchase_event" ADD CONSTRAINT "purchaseEvent_source_check"
  CHECK (("source_type" = 'platform_order' AND "order_id" IS NOT NULL AND "purchase_id" IS NULL) OR ("source_type" = 'manual_purchase' AND "purchase_id" IS NOT NULL AND "order_id" IS NULL));
--> statement-breakpoint
ALTER TABLE "inventory_movement" ADD CONSTRAINT "inventoryMovement_quantity_check"
  CHECK ("quantity" > 0);
--> statement-breakpoint
ALTER TABLE "inventory_movement" ADD CONSTRAINT "inventoryMovement_cost_check"
  CHECK (("unit_cost" IS NULL OR "unit_cost" >= 0) AND ("total_cost" IS NULL OR "total_cost" >= 0));
--> statement-breakpoint
ALTER TABLE "product_variant" ADD CONSTRAINT "product_variant_exchange_credit_nonnegative"
  CHECK ("exchange_credit_amount" >= 0);
--> statement-breakpoint
ALTER TABLE "order_item" ADD CONSTRAINT "order_item_empty_pack_quantities_valid"
  CHECK ("expected_empty_pack_qty" >= 0 AND "collected_empty_pack_qty" >= 0 AND "converted_to_new_qty" >= 0 AND "collected_empty_pack_qty" + "converted_to_new_qty" <= "expected_empty_pack_qty");
--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_single_purchase_source_check"
  CHECK ((("order_id" IS NOT NULL)::integer + ("purchase_id" IS NOT NULL)::integer) = 1);
--> statement-breakpoint
-- Indexes
CREATE INDEX IF NOT EXISTS "product_variant_catalog_variant_idx" ON "product_variant" ("catalog_variant_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "product_variant_product_catalog_active_unique"
  ON "product_variant" ("product_id", "catalog_variant_id")
  WHERE "is_active" = true AND "catalog_variant_id" IS NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "brand_global_slug_unique" ON "brand" ("slug") WHERE "owner_id" IS NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "brand_owner_slug_unique" ON "brand" ("owner_id", "slug") WHERE "owner_id" IS NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "brand_owner_idx" ON "brand" ("owner_type", "owner_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "variant_option_scope_signature_unique"
  ON "variant_option" (COALESCE("owner_id", ''), COALESCE("type_id", 0), COALESCE("category_id", 0), "canonical_signature")
  WHERE "canonical_signature" IS NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "variant_option_owner_idx" ON "variant_option" ("owner_type", "owner_id");
--> statement-breakpoint
-- Stock integrity view
CREATE OR REPLACE VIEW "shop_inventory_integrity_violations" AS
SELECT
    i."id" AS "inventory_id",
    i."owner_id",
    i."variant_id",
    pv."sku" AS "local_sku",
    p."creator_source",
    p."created_by_id",
    pv."catalog_variant_id"
FROM "inventory" i
JOIN "product_variant" pv ON pv."id" = i."variant_id"
JOIN "product" p ON p."id" = pv."product_id"
WHERE i."owner_type" = 'shop'
  AND (
    p."creator_source" <> 'shop'
    OR p."created_by_id" IS DISTINCT FROM i."owner_id"
  );
--> statement-breakpoint
-- Stock and order guards
CREATE OR REPLACE FUNCTION assert_inventory_variant_owner()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  variant_creator product_creator_source;
  variant_owner text;
BEGIN
  SELECT
    p.creator_source,
    COALESCE(p.created_by_id, p.created_by_warehouse_id)
  INTO variant_creator, variant_owner
  FROM product_variant pv
  JOIN product p ON p.id = pv.product_id
  WHERE pv.id = NEW.variant_id;

  IF variant_creator IS NULL THEN
    RAISE EXCEPTION 'Inventory variant % has no product owner', NEW.variant_id;
  END IF;

  IF NEW.owner_type = 'shop'
     AND (variant_creator <> 'shop' OR variant_owner IS DISTINCT FROM NEW.owner_id) THEN
    RAISE EXCEPTION
      'Shop inventory owner % cannot reference % variant % owned by %',
      NEW.owner_id, variant_creator, NEW.variant_id, variant_owner;
  END IF;

  IF NEW.owner_type = 'warehouse'
     AND (variant_creator <> 'warehouse' OR variant_owner IS DISTINCT FROM NEW.owner_id) THEN
    RAISE EXCEPTION
      'Warehouse inventory owner % cannot reference % variant % owned by %',
      NEW.owner_id, variant_creator, NEW.variant_id, variant_owner;
  END IF;

  RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS inventory_variant_owner_guard ON inventory;
--> statement-breakpoint
CREATE TRIGGER inventory_variant_owner_guard
BEFORE INSERT OR UPDATE OF owner_type, owner_id, variant_id
ON inventory
FOR EACH ROW
EXECUTE FUNCTION assert_inventory_variant_owner();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION assert_b2b_order_item_catalog_identity()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  current_order_type b2b_order_type;
  source_option_id integer;
  source_catalog_id integer;
  target_catalog_id integer;
  allowed_conversion_target_id integer;
BEGIN
  SELECT o.order_type INTO current_order_type
  FROM "order" o
  WHERE o.id = NEW.order_id;

  IF current_order_type IS DISTINCT FROM 'b2b' OR NEW.variant_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT pv.source_variant_option_id, pv.catalog_variant_id
  INTO source_option_id, source_catalog_id
  FROM product_variant pv
  WHERE pv.id = NEW.variant_id;

  -- Legacy unstructured lines remain compatible. Every structured B2B line
  -- created after this migration must carry the canonical source identity.
  IF source_option_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF source_catalog_id IS NULL
     OR NEW.catalog_variant_id IS NULL
     OR NEW.catalog_variant_id IS DISTINCT FROM source_catalog_id THEN
    RAISE EXCEPTION
      'Structured B2B order item must match source catalog variant (source %, supplied %)',
      source_catalog_id, NEW.catalog_variant_id;
  END IF;

  IF NEW.target_variant_id IS NOT NULL THEN
    SELECT pv.catalog_variant_id INTO target_catalog_id
    FROM product_variant pv
    WHERE pv.id = NEW.target_variant_id;

    SELECT cv.conversion_target_catalog_variant_id
    INTO allowed_conversion_target_id
    FROM catalog_variant cv
    WHERE cv.id = source_catalog_id;

    IF target_catalog_id IS NULL OR (
      target_catalog_id IS DISTINCT FROM source_catalog_id
      AND target_catalog_id IS DISTINCT FROM allowed_conversion_target_id
    ) THEN
      RAISE EXCEPTION
        'B2B target catalog variant % is incompatible with source %',
        target_catalog_id, source_catalog_id;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS b2b_order_item_catalog_identity_guard ON order_item;
--> statement-breakpoint
CREATE TRIGGER b2b_order_item_catalog_identity_guard
BEFORE INSERT OR UPDATE OF order_id, variant_id, target_variant_id, catalog_variant_id
ON order_item
FOR EACH ROW
EXECUTE FUNCTION assert_b2b_order_item_catalog_identity();
--> statement-breakpoint
-- Variant attributes the Create Product form offers
INSERT INTO "variant_attribute" ("name", "options", "sort_order") VALUES
('Type', '["New","Exchange","Refill","Regular","Premium","Standard"]'::jsonb, 0),
  ('Size', '["XS","S","M","L","XL","XXL","XXXL","28","30","32","34","36","38","39","40","41","42","43","44","12 KG","16 KG","30 KG","33 KG"]'::jsonb, 1),
  ('Weight', '["50g","100g","250g","500g","750g","1KG","2KG","5KG","10KG","15KG","20KG","25KG","30KG","50KG"]'::jsonb, 2),
  ('Pack', '["1 Pack","2 Pack","24 Pack","Single Pack","Family Pack","Combo Pack"]'::jsonb, 3),
  ('Brand', '["ACI","PRAN","Unilever","Bashundhara","Omera","Jamuna","Fresh","RFL","Walton","Samsung","Apple","Local Brand"]'::jsonb, 4),
  ('Colour', '["Black","White","Red","Blue","Green","Yellow","Brown","Grey","Pink","Purple","Orange","Navy Blue","Silver","Golden"]'::jsonb, 5),
  ('Model', '["Custom Model"]'::jsonb, 6),
  ('Storage', '["4/64GB","4/128GB","6/128GB","8/128GB","8/256GB","12/256GB","12/512GB","16/512GB","1TB"]'::jsonb, 7),
  ('Capacity', '["1L","2L","5L","10L","20L"]'::jsonb, 8),
  ('Quality', '["Premium","Standard","Regular","Grade A","Grade B","Grade C","Organic","Imported","Local"]'::jsonb, 9),
  ('Grade', '["Grade A","Grade B","Grade C"]'::jsonb, 10)
ON CONFLICT ("name") DO NOTHING;
