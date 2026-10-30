CREATE TABLE "booking_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"hotel_name" text NOT NULL,
	"city" text NOT NULL,
	"check_in" timestamp with time zone NOT NULL,
	"check_out" timestamp with time zone NOT NULL,
	"room_type" text NOT NULL,
	"guests" integer NOT NULL,
	"breakfast" text NOT NULL,
	"cancellation_policy" text NOT NULL,
	"currency" text DEFAULT 'CNY' NOT NULL,
	"status" text DEFAULT 'watching' NOT NULL,
	"target_price_minor" bigint,
	"planned_book_at" timestamp with time zone,
	"next_check_at" timestamp with time zone,
	"notes" text,
	"idempotency_key" text NOT NULL,
	"booked_at" timestamp with time zone,
	"actual_booked_minor" bigint,
	"actual_booked_currency" text,
	"booked_quote_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "booking_plan_owner_key" UNIQUE("owner_id","idempotency_key"),
	CONSTRAINT "booking_plan_status" CHECK ("booking_plans"."status" IN ('watching', 'draft', 'booked', 'abandoned', 'cancelled')),
	CONSTRAINT "booking_plan_guests" CHECK ("booking_plans"."guests" BETWEEN 1 AND 20),
	CONSTRAINT "booking_plan_dates" CHECK ("booking_plans"."check_out" > "booking_plans"."check_in"),
	CONSTRAINT "booking_plan_money" CHECK ("booking_plans"."target_price_minor" IS NULL OR "booking_plans"."target_price_minor" >= 0)
);
--> statement-breakpoint
CREATE TABLE "booking_quotes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"booking_plan_id" uuid NOT NULL,
	"channel" text NOT NULL,
	"currency" text DEFAULT 'CNY' NOT NULL,
	"original_price_minor" bigint NOT NULL,
	"taxes_minor" bigint DEFAULT 0 NOT NULL,
	"fees_minor" bigint DEFAULT 0 NOT NULL,
	"discount_minor" bigint DEFAULT 0 NOT NULL,
	"points_used" bigint DEFAULT 0 NOT NULL,
	"points_earned" bigint,
	"point_value_micros" bigint,
	"quoted_at" timestamp with time zone NOT NULL,
	"source_url" text,
	"evidence_path" text,
	"evidence_mime" text,
	"evidence_size" integer,
	"room_type" text NOT NULL,
	"breakfast" text NOT NULL,
	"cancellation_policy" text NOT NULL,
	"check_in" timestamp with time zone NOT NULL,
	"check_out" timestamp with time zone NOT NULL,
	"guests" integer NOT NULL,
	"discount_label" text,
	"confirmed_benefits" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"notes" text,
	"idempotency_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "booking_quote_owner_key" UNIQUE("owner_id","idempotency_key"),
	CONSTRAINT "booking_quote_money" CHECK ("booking_quotes"."original_price_minor" >= 0 AND "booking_quotes"."taxes_minor" >= 0 AND "booking_quotes"."fees_minor" >= 0 AND "booking_quotes"."discount_minor" >= 0),
	CONSTRAINT "booking_quote_points" CHECK ("booking_quotes"."points_used" >= 0 AND ("booking_quotes"."points_earned" IS NULL OR "booking_quotes"."points_earned" >= 0) AND ("booking_quotes"."point_value_micros" IS NULL OR "booking_quotes"."point_value_micros" >= 0)),
	CONSTRAINT "booking_quote_evidence" CHECK ("booking_quotes"."evidence_path" IS NULL OR ("booking_quotes"."evidence_mime" IS NOT NULL AND "booking_quotes"."evidence_size" IS NOT NULL AND "booking_quotes"."evidence_size" > 0 AND "booking_quotes"."evidence_size" <= 4194304)),
	CONSTRAINT "booking_quote_guests" CHECK ("booking_quotes"."guests" BETWEEN 1 AND 20)
);
--> statement-breakpoint
ALTER TABLE "booking_plans" ADD CONSTRAINT "booking_plans_owner_id_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."owners"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_quotes" ADD CONSTRAINT "booking_quotes_owner_id_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."owners"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_quotes" ADD CONSTRAINT "booking_quotes_booking_plan_id_booking_plans_id_fk" FOREIGN KEY ("booking_plan_id") REFERENCES "public"."booking_plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "booking_plan_owner_next_check" ON "booking_plans" USING btree ("owner_id","status","next_check_at");--> statement-breakpoint
CREATE INDEX "booking_quote_plan_time" ON "booking_quotes" USING btree ("booking_plan_id","quoted_at");--> statement-breakpoint
CREATE INDEX "booking_quote_owner_channel" ON "booking_quotes" USING btree ("owner_id","channel","quoted_at");