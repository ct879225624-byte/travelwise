import { NextResponse } from "next/server";
import { trackForRequest } from "@/modules/analytics/service";
import { GUEST_COOKIE, signGuestCookie } from "@/modules/guest/cookie";
import { GuestCapacityError } from "@/modules/guest/service";

// Relative Location keeps redirects correct behind the reverse proxy.
export function seeOther(location: string) {
  return new NextResponse(null, { status: 303, headers: { Location: location, "Cache-Control": "no-store" } });
}

export async function enterSandbox(request: Request, guest: { ownerId: string; expiresAt: Date }, event: "sandbox_start" | "sandbox_reset") {
  await trackForRequest(request, event, { id: guest.ownerId, kind: "guest", expiresAt: guest.expiresAt });
  const response = seeOther("/me");
  response.cookies.set(GUEST_COOKIE, signGuestCookie(guest.ownerId, guest.expiresAt, process.env.AUTH_SECRET ?? ""), {
    httpOnly: true, sameSite: "lax", path: "/", secure: process.env.NODE_ENV === "production", expires: guest.expiresAt,
  });
  return response;
}

export function startFailed(error: unknown) {
  if (error instanceof GuestCapacityError) return seeOther("/?trial=full#try");
  throw error;
}
