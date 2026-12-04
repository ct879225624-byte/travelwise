import { createHmac, timingSafeEqual } from "node:crypto";

export const GUEST_COOKIE = "tw_guest";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function mac(payload: string, secret: string) {
  const key = createHmac("sha256", secret).update("travelwise-guest-cookie-v1").digest();
  return createHmac("sha256", key).update(payload).digest();
}

export function signGuestCookie(ownerId: string, expiresAt: Date, secret: string): string {
  if (!secret) throw new Error("Guest cookie secret is not configured");
  const payload = `${ownerId}.${expiresAt.getTime()}`;
  return `${payload}.${mac(payload, secret).toString("base64url")}`;
}

// Proves only that this server issued the cookie; callers must still confirm the guest row in the database.
export function verifyGuestCookie(value: string | undefined, secret: string, now = new Date()): { ownerId: string; expiresAt: Date } | null {
  if (!value || !secret) return null;
  const parts = value.split(".");
  if (parts.length !== 3) return null;
  const [ownerId, expiry, signature] = parts;
  if (!UUID.test(ownerId) || !/^\d{1,15}$/.test(expiry)) return null;
  const expected = mac(`${ownerId}.${expiry}`, secret);
  const actual = Buffer.from(signature, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  const expiresAt = new Date(Number(expiry));
  return expiresAt.getTime() > now.getTime() ? { ownerId, expiresAt } : null;
}
