import { redirect } from "next/navigation";
import { listBookingPlans } from "@/modules/booking/service";
import { BookingCenter } from "../booking-center";

export const dynamic = "force-dynamic";
export default async function BookingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let plans; try { plans = await listBookingPlans(); } catch { redirect(`/admin/login?callbackUrl=/booking/${id}`); }
  const initialPlans = JSON.parse(JSON.stringify(plans, (_key, value) => typeof value === "bigint" ? value.toString() : value instanceof Date ? value.toISOString() : value));
  return <BookingCenter focusId={id} initialPlans={initialPlans} />;
}
