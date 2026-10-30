ALTER TABLE "booking_quotes" DROP CONSTRAINT "booking_quotes_booking_plan_id_booking_plans_id_fk";
--> statement-breakpoint
ALTER TABLE "booking_quotes" ADD CONSTRAINT "booking_quotes_booking_plan_id_booking_plans_id_fk" FOREIGN KEY ("booking_plan_id") REFERENCES "public"."booking_plans"("id") ON DELETE no action ON UPDATE no action;