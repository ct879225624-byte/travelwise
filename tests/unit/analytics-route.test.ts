import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const state = vi.hoisted(() => ({ trackBeacon: vi.fn() }));
vi.mock("@/modules/analytics/service", () => ({ SID_COOKIE: "tw_sid", trackBeacon: state.trackBeacon }));

import { POST } from "@/app/api/events/route";

const SID = "00000000-0000-4000-8000-0000000000d1";
let ip = 0;
const beacon = (body: unknown, options: { origin?: string; cookie?: string } = {}) => new NextRequest("https://travelwise.test/api/events", {
  method: "POST", body: typeof body === "string" ? body : JSON.stringify(body),
  headers: { origin: options.origin ?? "https://travelwise.test", "content-type": "text/plain;charset=UTF-8", "x-forwarded-for": `192.0.2.${++ip}`, ...(options.cookie ? { cookie: options.cookie } : {}) },
});

beforeEach(() => { state.trackBeacon.mockReset().mockResolvedValue({ newSessionId: null }); });

describe("POST /api/events", () => {
  it("records a whitelisted page event", async () => {
    const res = await POST(beacon({ event: "home_view" }, { cookie: `tw_sid=${SID}` }));
    expect(res.status).toBe(204);
    expect(state.trackBeacon).toHaveBeenCalledWith(expect.anything(), "home_view");
  });
  it("ignores server-only and unknown event names", async () => {
    for (const event of ["sandbox_start", "quote_added", "points_recorded", "nope"]) expect((await POST(beacon({ event }))).status).toBe(204);
    expect((await POST(beacon("not json"))).status).toBe(204);
    expect(state.trackBeacon).not.toHaveBeenCalled();
  });
  it("rejects cross-site beacons", async () => {
    const res = await POST(beacon({ event: "home_view" }, { origin: "https://evil.test" }));
    expect(res.status).toBe(403); expect(state.trackBeacon).not.toHaveBeenCalled();
  });
  it("issues an anonymous session cookie when the service starts a session", async () => {
    state.trackBeacon.mockResolvedValueOnce({ newSessionId: SID });
    const cookie = (await POST(beacon({ event: "case_view" }))).headers.get("set-cookie") ?? "";
    expect(cookie).toMatch(new RegExp(`^tw_sid=${SID}`)); expect(cookie).toMatch(/HttpOnly/i); expect(cookie).toMatch(/SameSite=lax/i); expect(cookie).toMatch(/Max-Age=31536000/);
  });
  it("rate-limits one IP to 60 events a minute", async () => {
    const fixed = () => new NextRequest("https://travelwise.test/api/events", { method: "POST", body: JSON.stringify({ event: "home_view" }), headers: { origin: "https://travelwise.test", "x-forwarded-for": "198.18.0.1" } });
    for (let i = 0; i < 61; i++) expect((await POST(fixed())).status).toBe(204);
    expect(state.trackBeacon).toHaveBeenCalledTimes(60);
  });
});
