import { redirect } from "next/navigation";
import { listBookingPlans } from "@/modules/booking/service";
import { BookingCenter } from "../booking-center";
import { TrackEvent } from "@/components/track-event";

export const dynamic = "force-dynamic";
export default async function BookingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let plans; try { plans = await listBookingPlans(); } catch { redirect("/#try"); }
  const initialPlans = JSON.parse(JSON.stringify(plans, (_key, value) => typeof value === "bigint" ? value.toString() : value instanceof Date ? value.toISOString() : value));
  const comparing = (plans.find((plan) => plan.id === id)?.quotes.length ?? 0) >= 2;
  return <>{comparing && <TrackEvent event="comparison_viewed" />}<BookingCenter focusId={id} initialPlans={initialPlans} /></>;
}
