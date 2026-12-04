import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import postgres, { type Sql } from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import type { Database } from "@/db/client";
import * as s from "@/db/schema";
import { requireTestDatabaseUrl } from "@/shared/env";

const ctx = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock("@/db/client", () => ({ getDatabase: () => { if (!ctx.db) throw new Error("Test database is not connected"); return ctx.db; } }));
vi.mock("@/modules/admin/auth", () => ({ getAdmin: async () => null }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

import { dailyCounts, funnel, recordEvent, SID_COOKIE, trackForRequest } from "@/modules/analytics/service";
import type { AnalyticsEventName } from "@/db/schema";

let client: Sql; let db: Database;
const minute = 60e3;
async function session(events: AnalyticsEventName[], start = Date.now() - 3600e3) {
  const sessionId = randomUUID();
  await db.insert(s.analyticsEvents).values(events.map((event, i) => ({ sessionId, actor: "anonymous" as const, event, occurredAt: new Date(start + i * minute) })));
  return sessionId;
}
const withSid = (sid?: string) => new Request("https://travelwise.test/x", { headers: sid ? { cookie: `other=1; ${SID_COOKIE}=${sid}` } : {} });
const rowsFor = async (sid: string) => client`SELECT actor, event FROM analytics_events WHERE session_id = ${sid}`;

describe("anonymous usage analytics", () => {
  beforeAll(async () => { client = postgres(requireTestDatabaseUrl(), { max: 4, connect_timeout: 5, onnotice: () => {} }); db = drizzle(client, { schema: s }); ctx.db = db; await migrate(db, { migrationsFolder: "./drizzle" }); });
  beforeEach(async () => { ctx.db = db; await client`TRUNCATE analytics_events`; });
  afterAll(async () => { ctx.db = undefined; if (client) { await client`TRUNCATE analytics_events`; await client.end(); } });

  it("counts each funnel step only for sessions that reached the previous step", async () => {
    await session(["home_view", "sandbox_start", "booking_view", "quote_import_used", "comparison_viewed"]);
    await session(["home_view", "sandbox_start", "booking_view"]);
    await session(["sandbox_start"]);
    const result = await funnel(7);
    expect(result.map((x) => x.step)).toEqual(["home_view", "sandbox_start", "booking_view", "quote_added", "comparison_viewed"]);
    expect(result.map((x) => x.sessions)).toEqual([2, 2, 2, 1, 1]);
  });

  it("ignores events outside the window", async () => {
    await session(["home_view", "sandbox_start"], Date.now() - 8 * 864e5);
    expect((await funnel(7)).map((x) => x.sessions)).toEqual([0, 0, 0, 0, 0]);
    expect((await funnel(30)).map((x) => x.sessions)).toEqual([1, 1, 0, 0, 0]);
  });

  it("counts events per Hong Kong day", async () => {
    // 2026-12-03T17:00Z is 2026-12-04 01:00 in Hong Kong.
    const sid = randomUUID();
    await db.insert(s.analyticsEvents).values([
      { sessionId: sid, actor: "anonymous", event: "home_view", occurredAt: new Date("2026-12-03T17:00:00Z") },
      { sessionId: sid, actor: "guest", event: "home_view", occurredAt: new Date("2026-12-03T18:00:00Z") },
    ]);
    expect(await dailyCounts(7, new Date("2026-12-05T00:00:00Z"))).toEqual([{ day: "2026-12-04", event: "home_view", count: 2 }]);
  });

  it("recordEvent swallows db errors", async () => {
    ctx.db = { insert: () => { throw new Error("db down"); } };
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(recordEvent("home_view", { sessionId: randomUUID(), actor: "anonymous" })).resolves.toBeUndefined();
    expect(spy).toHaveBeenCalledWith("Analytics event was not recorded");
    expect(JSON.stringify(spy.mock.calls)).not.toContain("db down");
    spy.mockRestore();
  });

  it("records guests and anonymous visitors but never the admin Owner", async () => {
    const sid = randomUUID();
    await trackForRequest(withSid(sid), "quote_added", { id: randomUUID(), kind: "guest", expiresAt: new Date() });
    await trackForRequest(withSid(sid), "booking_view", null);
    await trackForRequest(withSid(sid), "points_recorded", { id: randomUUID(), kind: "owner", expiresAt: null });
    expect((await rowsFor(sid)).map((r) => `${r.actor}:${r.event}`).sort()).toEqual(["anonymous:booking_view", "guest:quote_added"]);
  });

  it("skips requests without a valid session cookie", async () => {
    await trackForRequest(withSid(), "booking_view", null);
    await trackForRequest(withSid("not-a-uuid"), "booking_view", null);
    expect((await client`SELECT count(*)::int AS n FROM analytics_events`)[0].n).toBe(0);
  });
});
