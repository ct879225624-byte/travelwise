import { redirect } from "next/navigation";
import { listBookingPlans } from "@/modules/booking/service";
import { BookingCenter } from "./booking-center";
import { TrackEvent } from "@/components/track-event";

export const dynamic = "force-dynamic";
export const metadata = { title: "酒店预订决策 · 我的 TravelWise", robots: { index: false, follow: false } };
export default async function BookingPage() {
  let plans; try { plans = await listBookingPlans(); } catch { redirect("/#try"); }
  const initialPlans = JSON.parse(JSON.stringify(plans, (_key, value) => typeof value === "bigint" ? value.toString() : value instanceof Date ? value.toISOString() : value));
  return <><TrackEvent event="booking_view" /><BookingCenter initialPlans={initialPlans} /></>;
}
