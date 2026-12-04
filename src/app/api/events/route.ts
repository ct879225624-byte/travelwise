import { NextResponse } from "next/server";
import { z } from "zod";
import { SID_COOKIE, trackBeacon } from "@/modules/analytics/service";
import { clientIp, createIpLimiter } from "@/modules/guest/limiter";
import { readLimitedText, sameOrigin } from "@/shared/request-security";

// Only page views and the client-side calculator; write events are recorded server-side after the write succeeds.
const beaconEvent = z.object({ event: z.enum(["home_view", "case_view", "booking_view", "comparison_viewed", "calculator_used"]) });
const limiter = createIpLimiter(60, 60e3);
const noContent = () => new NextResponse(null, { status: 204 });

// Beacons send text/plain (a CORS-safelisted type), so the body is parsed by hand.
export async function POST(request: Request) {
  if (!sameOrigin(request)) return new Response("Forbidden", { status: 403 });
  if (!limiter.consume(clientIp(request))) return noContent();
  let event;
  try { event = beaconEvent.parse(JSON.parse(await readLimitedText(request, 1024))).event; } catch { return noContent(); }
  const { newSessionId } = await trackBeacon(request, event);
  const response = noContent();
  if (newSessionId) response.cookies.set(SID_COOKIE, newSessionId, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 365 * 24 * 3600, secure: process.env.NODE_ENV === "production" });
  return response;
}
