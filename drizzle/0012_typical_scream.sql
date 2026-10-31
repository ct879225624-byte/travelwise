CREATE TABLE "booking_quote_imports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"booking_plan_id" uuid,
	"input_type" text NOT NULL,
	"raw_text" text NOT NULL,
	"source_url" text,
	"parse_version" text NOT NULL,
	"parsed_fields" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"uncertain_fields" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"manual_revisions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "booking_quote_import_type" CHECK ("booking_quote_imports"."input_type" IN ('text', 'csv', 'structured')),
	CONSTRAINT "booking_quote_import_status" CHECK ("booking_quote_imports"."status" IN ('draft', 'saved', 'deleted'))
);
--> statement-breakpoint
ALTER TABLE "booking_quotes" ADD COLUMN "import_id" uuid;--> statement-breakpoint
ALTER TABLE "booking_quotes" ADD COLUMN "hotel_key" text;--> statement-breakpoint
ALTER TABLE "booking_quotes" ADD COLUMN "bed_type" text;--> statement-breakpoint
ALTER TABLE "booking_quotes" ADD COLUMN "taxes_included" boolean;--> statement-breakpoint
ALTER TABLE "booking_quotes" ADD COLUMN "fees_included" boolean;--> statement-breakpoint
ALTER TABLE "booking_quotes" ADD COLUMN "payment_type" text DEFAULT 'unknown' NOT NULL;--> statement-breakpoint
ALTER TABLE "booking_quotes" ADD COLUMN "access_scope" text DEFAULT 'unknown' NOT NULL;--> statement-breakpoint
ALTER TABLE "booking_quotes" ADD COLUMN "comparability_key" text;--> statement-breakpoint
ALTER TABLE "booking_quotes" ADD COLUMN "comparability_status" text DEFAULT 'legacy' NOT NULL;--> statement-breakpoint
ALTER TABLE "booking_quote_imports" ADD CONSTRAINT "booking_quote_imports_owner_id_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."owners"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_quote_imports" ADD CONSTRAINT "booking_quote_imports_booking_plan_id_booking_plans_id_fk" FOREIGN KEY ("booking_plan_id") REFERENCES "public"."booking_plans"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "booking_quote_import_owner_created" ON "booking_quote_imports" USING btree ("owner_id","created_at");--> statement-breakpoint
ALTER TABLE "booking_quotes" ADD CONSTRAINT "booking_quotes_import_id_booking_quote_imports_id_fk" FOREIGN KEY ("import_id") REFERENCES "public"."booking_quote_imports"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_quotes" ADD CONSTRAINT "booking_quote_payment_type" CHECK ("booking_quotes"."payment_type" IN ('prepay', 'pay-at-hotel', 'guarantee', 'unknown'));--> statement-breakpoint
ALTER TABLE "booking_quotes" ADD CONSTRAINT "booking_quote_access_scope" CHECK ("booking_quotes"."access_scope" IN ('public', 'member', 'coupon', 'corporate', 'unknown'));--> statement-breakpoint
ALTER TABLE "booking_quotes" ADD CONSTRAINT "booking_quote_comparability_status" CHECK ("booking_quotes"."comparability_status" IN ('legacy', 'strict', 'partial', 'insufficient'));