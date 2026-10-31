import "server-only";
import { NextRequest } from "next/server";
import { bookingEvidence, readBookingEvidence } from "@/modules/booking/service";
import { apiError, ownerApi } from "../../../../_shared";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string; quoteId: string }> }) {
  try {
    await ownerApi(request); const { id, quoteId } = await params; const quote = await bookingEvidence(id, quoteId);
    const body = await readBookingEvidence(quote.ownerId, quote.evidencePath);
    return new Response(body, { headers: { "Content-Type": quote.evidenceMime, "Content-Length": String(body.byteLength), "Content-Disposition": "inline", "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" } });
  } catch (error) { return apiError(error); }
}
