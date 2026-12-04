import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import postgres, { type Sql } from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import type { Database } from "@/db/client";
import * as s from "@/db/schema";
import { requireTestDatabaseUrl } from "@/shared/env";

const ctx = vi.hoisted(() => ({ db: undefined as Database | undefined, failScenario: false }));
vi.mock("@/db/client", () => ({ getDatabase: () => { if (!ctx.db) throw new Error("Test database is not connected"); return ctx.db; } }));
vi.mock("@/modules/admin/auth", () => ({ getAdmin: async () => null }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/modules/booking/evidence-storage", async (original) => ({ ...(await original<object>()), withEvidenceBackupLock: <T>(fn: () => Promise<T>) => fn() }));
vi.mock("@/modules/personal/service", async (original) => {
  const real = await original<typeof import("@/modules/personal/service")>();
  return { ...real, saveScenario: async (...args: Parameters<typeof real.saveScenario>) => { if (ctx.failScenario) throw new Error("示例方案写入失败（测试注入）"); return real.saveScenario(...args); } };
});

import { withOwner, type Actor } from "@/modules/personal/auth";
import { dashboard } from "@/modules/personal/service";
import { getBookingPlan, listBookingPlans } from "@/modules/booking/service";
import { compareBookingQuotes, sameBookingConditions } from "@/modules/booking/calculation";
import { createGuest, GuestCapacityError, resetCurrentGuest } from "@/modules/guest/service";

let client: Sql; let db: Database;
const OWNED = ["booking_quotes", "booking_quote_imports", "booking_plans", "reward_records", "action_tasks", "point_transactions", "actions", "point_batches", "saved_scenarios", "opportunity_profiles", "personal_reminders", "wallets"];
const guestActor = (g: { ownerId: string; expiresAt: Date }): Actor => ({ id: g.ownerId, kind: "guest", expiresAt: g.expiresAt });

describe("guest sandbox lifecycle", () => {
  beforeAll(async () => {
    client = postgres(requireTestDatabaseUrl(), { max: 4, connect_timeout: 5, onnotice: () => {} }); db = drizzle(client, { schema: s }); ctx.db = db;
    await migrate(db, { migrationsFolder: "./drizzle" });
    await db.insert(s.programs).values({ code: "jinjiang-rewards", name: "锦江荟", kind: "hotel", pointsName: "锦江积分" }).onConflictDoNothing();
  });
  beforeEach(async () => { ctx.failScenario = false; await client`TRUNCATE owners, audit_logs CASCADE`; });
  afterAll(async () => { ctx.db = undefined; if (client) { await client`TRUNCATE programs, owners, audit_logs CASCADE`; await client.end(); } });

  it("seeds sample data visible only to that guest", async () => {
    const a = await createGuest(); const b = await createGuest();
    const plansA = await withOwner(guestActor(a), () => listBookingPlans());
    const plansB = await withOwner(guestActor(b), () => listBookingPlans());
    expect(plansA.length).toBeGreaterThan(0);
    expect(plansA.map((p) => p.ownerId).every((id) => id === a.ownerId)).toBe(true);
    expect(plansB.map((p) => p.id).some((id) => plansA.some((p) => p.id === id))).toBe(false);
    const board = await withOwner(guestActor(a), () => dashboard());
    expect(board.batches).toHaveLength(4);
    expect(board.batches.filter((x) => x.expiresAt && x.expiresAt.getTime() - Date.now() < 30 * 864e5)).toHaveLength(1);
    expect(a.expiresAt.getTime() - Date.now()).toBeGreaterThan(23.9 * 3600e3);
  });

  it("sample booking compares two quotes and blocks the third", async () => {
    const g = await createGuest();
    const plans = await withOwner(guestActor(g), () => listBookingPlans());
    const quotes = (await Promise.all(plans.map((p) => withOwner(guestActor(g), () => getBookingPlan(p.id))))).flatMap((p) => p.quotes);
    expect(quotes).toHaveLength(3);
    const comparablePlan = plans.find((p) => p.quotes.length === 2)!;
    const result = compareBookingQuotes(comparablePlan.quotes);
    expect(result.comparable).toBe(true);
    expect(result.status).toBe("determinate");
    const lowest = [...result.quotes].sort((x, y) => Number(x.effectiveCostMicros! - y.effectiveCostMicros!))[0];
    expect(result.recommendation).toBe(lowest.channel);
    // The sample is chosen so the lower sticker price is NOT the lower effective cost.
    const lowestSticker = [...comparablePlan.quotes].sort((x, y) => Number(x.originalPriceMinor - y.originalPriceMinor))[0];
    expect(lowest.channel).not.toBe(lowestSticker.channel);
    const odd = plans.find((p) => p.quotes.length === 1)!.quotes[0];
    expect(sameBookingConditions(comparablePlan.quotes[0], odd)).toBe(false);
    expect(compareBookingQuotes([...comparablePlan.quotes, odd]).recommendation).toBeNull();
    for (const q of quotes) expect(`${q.channel}${q.notes ?? ""}`).toContain("示例");
  });

  it("failed seeding removes the half-created guest", async () => {
    ctx.failScenario = true;
    await expect(createGuest()).rejects.toThrow("示例方案写入失败");
    expect((await client`SELECT count(*)::int AS n FROM owners WHERE kind = 'guest'`)[0].n).toBe(0);
    for (const table of OWNED) expect((await client.unsafe(`SELECT count(*)::int AS n FROM ${table}`))[0].n, table).toBe(0);
  });

  it("refuses beyond active cap", async () => {
    await createGuest(new Date(), { cap: 1 });
    await expect(createGuest(new Date(), { cap: 1 })).rejects.toBeInstanceOf(GuestCapacityError);
  });

  it("resetCurrentGuest replaces the current guest and removes the old one", async () => {
    const old = await createGuest();
    const fresh = await withOwner(guestActor(old), () => resetCurrentGuest());
    expect(fresh?.ownerId).toBeDefined(); expect(fresh?.ownerId).not.toBe(old.ownerId);
    expect((await client`SELECT count(*)::int AS n FROM owners WHERE id = ${old.ownerId}`)[0].n).toBe(0);
    expect((await client`SELECT count(*)::int AS n FROM booking_plans WHERE owner_id = ${fresh!.ownerId}`)[0].n).toBeGreaterThan(0);
  });
  it("concurrent resets with one cookie create exactly one new guest", async () => {
    const old = await createGuest();
    const guests = async () => (await client`SELECT count(*)::int AS n FROM owners WHERE kind = 'guest'`)[0].n;
    const before = await guests();
    const results = await withOwner(guestActor(old), () => Promise.all([1, 2, 3].map(() => resetCurrentGuest())));
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await guests()).toBe(before);
  });
  it("resetCurrentGuest does nothing for the Owner", async () => {
    const [ownerRow] = await db.insert(s.owners).values({ authSubject: "reset-owner@test.local" }).returning();
    const before = (await client`SELECT count(*)::int AS n FROM owners`)[0].n;
    expect(await withOwner({ id: ownerRow.id, kind: "owner", expiresAt: null }, () => resetCurrentGuest())).toBeNull();
    expect((await client`SELECT count(*)::int AS n FROM owners`)[0].n).toBe(before);
  });
});
