import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const state = vi.hoisted(() => ({ admin: null as { email: string } | null, createGuest: vi.fn(), resetCurrentGuest: vi.fn(), track: vi.fn() }));
vi.mock("@/modules/analytics/service", () => ({ trackForRequest: state.track }));
vi.mock("@/modules/admin/auth", () => ({ getAdmin: async () => state.admin }));
vi.mock("@/modules/guest/service", () => {
  class GuestCapacityError extends Error {}
  return { GuestCapacityError, createGuest: state.createGuest, resetCurrentGuest: state.resetCurrentGuest };
});

import { POST as start } from "@/app/api/guest/start/route";
import { POST as reset } from "@/app/api/guest/reset/route";
import { GuestCapacityError } from "@/modules/guest/service";
import { verifyGuestCookie } from "@/modules/guest/cookie";

const SECRET = "route-test-secret";
const NEW_ID = "00000000-0000-4000-8000-0000000000aa";
const post = (path: string, ip: string, origin = "https://travelwise.test") => new NextRequest(`https://travelwise.test${path}`, { method: "POST", headers: { origin, "x-forwarded-for": ip } });

beforeEach(() => {
  process.env.AUTH_SECRET = SECRET;
  state.admin = null; state.track.mockReset();
  state.createGuest.mockReset().mockResolvedValue({ ownerId: NEW_ID, expiresAt: new Date(Date.now() + 864e5) });
  state.resetCurrentGuest.mockReset().mockResolvedValue({ ownerId: NEW_ID, expiresAt: new Date(Date.now() + 864e5) });
});

describe("POST /api/guest/start", () => {
  it("creates a guest, sets a signed httpOnly cookie and goes to /me", async () => {
    const res = await start(post("/api/guest/start", "198.51.100.1"));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/me");
    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toMatch(/^tw_guest=/);
    expect(cookie).toMatch(/HttpOnly/i); expect(cookie).toMatch(/SameSite=lax/i); expect(cookie).toMatch(/Path=\//); expect(cookie).toMatch(/Expires=/);
    expect(verifyGuestCookie(decodeURIComponent(cookie.split(";")[0].slice("tw_guest=".length)), SECRET)?.ownerId).toBe(NEW_ID);
    expect(state.track).toHaveBeenCalledWith(expect.anything(), "sandbox_start", expect.objectContaining({ id: NEW_ID, kind: "guest" }));
  });
  it("rejects cross-site posts without creating", async () => {
    const res = await start(post("/api/guest/start", "198.51.100.2", "https://evil.test"));
    expect(res.status).toBe(403); expect(state.createGuest).not.toHaveBeenCalled();
  });
  it("sends a signed-in admin back home without a sandbox", async () => {
    state.admin = { email: "admin@test.local" };
    const res = await start(post("/api/guest/start", "198.51.100.3"));
    expect(res.headers.get("location")).toBe("/"); expect(res.headers.get("set-cookie")).toBeNull(); expect(state.createGuest).not.toHaveBeenCalled();
  });
  it("limits one IP to 5 sandboxes per hour", async () => {
    const codes = [];
    for (let i = 0; i < 6; i++) codes.push((await start(post("/api/guest/start", "198.51.100.4"))).headers.get("location"));
    expect(codes).toEqual(["/me", "/me", "/me", "/me", "/me", "/?trial=limited#try"]);
    expect(state.createGuest).toHaveBeenCalledTimes(5);
  });
  it("reports a full sandbox pool", async () => {
    state.createGuest.mockRejectedValueOnce(new GuestCapacityError());
    const res = await start(post("/api/guest/start", "198.51.100.5"));
    expect(res.headers.get("location")).toBe("/?trial=full#try"); expect(res.headers.get("set-cookie")).toBeNull();
  });
});

describe("POST /api/guest/reset", () => {
  it("issues a cookie for the replacement guest", async () => {
    const res = await reset(post("/api/guest/reset", "198.51.100.6"));
    expect(state.resetCurrentGuest).toHaveBeenCalledTimes(1);
    expect(res.headers.get("location")).toBe("/me");
    expect(res.headers.get("set-cookie")).toMatch(/^tw_guest=/);
    expect(state.track).toHaveBeenCalledWith(expect.anything(), "sandbox_reset", expect.objectContaining({ kind: "guest" }));
  });
  it("sends non-guests to the trial entry without a cookie", async () => {
    state.resetCurrentGuest.mockResolvedValueOnce(null);
    const res = await reset(post("/api/guest/reset", "198.51.100.7"));
    expect(res.headers.get("location")).toBe("/#try"); expect(res.headers.get("set-cookie")).toBeNull();
  });
  it("rejects cross-site resets", async () => {
    const res = await reset(post("/api/guest/reset", "198.51.100.8", "https://evil.test"));
    expect(res.status).toBe(403); expect(state.resetCurrentGuest).not.toHaveBeenCalled();
  });
});
