import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

type TestActor = { id: string; kind: "owner" | "guest"; expiresAt: Date | null };
const state = vi.hoisted(() => ({ actor: null as TestActor | null, createTask: vi.fn(), createBookingPlan: vi.fn() }));
vi.mock("@/modules/personal/auth", () => {
  class PersonalUnauthorizedError extends Error {}
  class PersonalForbiddenError extends Error {}
  return { PersonalUnauthorizedError, PersonalForbiddenError, requireOwner: async () => {
    if (!state.actor) throw new PersonalUnauthorizedError("Owner authentication required");
    return state.actor;
  } };
});
vi.mock("@/modules/personal/service", () => ({
  createTask: state.createTask, dashboard: vi.fn(), taskInputSchema: { safeParse: (data: unknown) => ({ success: true, data }) },
}));
vi.mock("@/modules/booking/service", () => ({ createBookingPlan: state.createBookingPlan, listBookingPlans: vi.fn() }));

import { apiError, ownerApi } from "@/app/api/personal/_shared";
import { POST as tasksPost } from "@/app/api/personal/tasks/route";
import { POST as bookingsPost } from "@/app/api/personal/bookings/route";

const FORBIDDEN = "试用版未开放此功能，可看案例页了解";
const guest: TestActor = { id: "00000000-0000-4000-8000-000000000001", kind: "guest", expiresAt: new Date(Date.now() + 864e5) };
const owner: TestActor = { id: "00000000-0000-4000-8000-000000000002", kind: "owner", expiresAt: null };
const request = (path = "/api/personal/x") => new NextRequest(`https://travelwise.test${path}`, { method: "POST", headers: { origin: "https://travelwise.test", "content-type": "application/json" }, body: "{}" });
async function caught(fn: () => Promise<unknown>) { try { await fn(); } catch (error) { return error; } throw new Error("expected rejection"); }

beforeEach(() => { state.actor = null; state.createTask.mockReset().mockResolvedValue({ id: "t" }); state.createBookingPlan.mockReset().mockResolvedValue({ id: "b" }); });

describe("ownerApi guest gate", () => {
  it("rejects a guest on a route without allowGuest with a fixed 403", async () => {
    state.actor = guest;
    for (const call of [() => ownerApi(request()), () => ownerApi(request(), true), () => ownerApi(request(), true, {}), () => ownerApi(request(), true, { allowGuest: false })]) {
      const response = apiError(await caught(call));
      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ error: FORBIDDEN });
      expect(response.headers.get("cache-control")).toBe("private, no-store");
    }
  });

  it("lets a guest through when the route allows guests", async () => {
    state.actor = guest;
    await expect(ownerApi(request(), true, { allowGuest: true })).resolves.toEqual(guest);
    await expect(ownerApi(request(), false, { allowGuest: true })).resolves.toEqual(guest);
  });

  it("lets the owner through regardless of allowGuest", async () => {
    state.actor = owner;
    await expect(ownerApi(request())).resolves.toEqual(owner);
    await expect(ownerApi(request(), true)).resolves.toEqual(owner);
    await expect(ownerApi(request(), true, { allowGuest: true })).resolves.toEqual(owner);
  });

  it("still returns 401 for anonymous callers and keeps CSRF for guests", async () => {
    const anonymous = apiError(await caught(() => ownerApi(request(), true, { allowGuest: true })));
    expect(anonymous.status).toBe(401);
    state.actor = guest;
    const crossSite = new NextRequest("https://travelwise.test/api/personal/x", { method: "POST", headers: { origin: "https://evil.test" } });
    const csrf = apiError(await caught(() => ownerApi(crossSite, true, { allowGuest: true })));
    expect(csrf.status).toBe(403);
    expect(await csrf.json()).toEqual({ error: "CSRF validation failed" });
  });

  it("blocks a guest at a real non-whitelisted route before the service runs", async () => {
    state.actor = guest;
    const response = await tasksPost(request("/api/personal/tasks"));
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: FORBIDDEN });
    expect(state.createTask).not.toHaveBeenCalled();
    state.actor = owner;
    expect((await tasksPost(request("/api/personal/tasks"))).status).toBe(201);
    expect(state.createTask).toHaveBeenCalledOnce();
  });

  it("lets a guest use a real whitelisted route", async () => {
    state.actor = guest;
    expect((await bookingsPost(request("/api/personal/bookings"))).status).toBe(201);
    expect(state.createBookingPlan).toHaveBeenCalledOnce();
  });
});
