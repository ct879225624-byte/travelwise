CREATE TYPE "public"."analytics_actor" AS ENUM('anonymous', 'guest');--> statement-breakpoint
CREATE TYPE "public"."analytics_event" AS ENUM('home_view', 'case_view', 'sandbox_start', 'booking_view', 'quote_added', 'quote_import_used', 'comparison_viewed', 'calculator_used', 'points_recorded', 'sandbox_reset');--> statement-breakpoint
CREATE TYPE "public"."owner_kind" AS ENUM('owner', 'guest');--> statement-breakpoint
CREATE TABLE "analytics_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"actor" "analytics_actor" NOT NULL,
	"event" "analytics_event" NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "owners" ADD COLUMN "kind" "owner_kind" DEFAULT 'owner' NOT NULL;--> statement-breakpoint
ALTER TABLE "owners" ADD COLUMN "expires_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "analytics_events_occurred_at" ON "analytics_events" USING btree ("occurred_at");--> statement-breakpoint
ALTER TABLE "owners" ADD CONSTRAINT "owner_guest_expiry" CHECK (("owners"."kind" = 'guest') = ("owners"."expires_at" IS NOT NULL));