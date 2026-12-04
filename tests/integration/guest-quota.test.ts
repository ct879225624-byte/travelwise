import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import postgres, { type Sql } from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import type { Database } from "@/db/client";
import * as s from "@/db/schema";
import { requireTestDatabaseUrl } from "@/shared/env";

const ctx = vi.hoisted(() => ({ db: undefined as Database | undefined, lockCalls: 0 }));
vi.mock("@/db/client", () => ({ getDatabase: () => { if (!ctx.db) throw new Error("Test database is not connected"); return ctx.db; } }));
vi.mock("@/modules/admin/auth", () => ({ getAdmin: async () => null }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/modules/booking/evidence-storage", async (original) => ({ ...(await original<object>()), withEvidenceBackupLock: <T>(fn: () => Promise<T>) => { ctx.lockCalls++; return fn(); } }));

import { withOwner, type Actor } from "@/modules/personal/auth";
import { addPoints, consumePoints, saveScenario } from "@/modules/personal/service";
import { addBookingQuote, createBookingPlan, createQuoteImport, deleteBookingPlan, deleteBookingQuote, updateBookingPlan } from "@/modules/booking/service";

let client: Sql; let db: Database; let program = "";
const day = 864e5;
const iso = (d: number) => new Date(Date.now() + d * day).toISOString();
const planInput = () => ({ hotelName: "额度测试酒店", city: "上海", checkIn: iso(10), checkOut: iso(11), roomType: "大床房", guests: 2, breakfast: "含早", cancellationPolicy: "可取消" });
const quoteInput = () => ({ channel: "额度渠道", originalPrice: "100.00", quotedAt: iso(0), roomType: "大床房", breakfast: "含早", cancellationPolicy: "可取消", checkIn: iso(10), checkOut: iso(11), guests: 2 });
async function actor(kind: "guest" | "owner"): Promise<Actor> {
  const [row] = await db.insert(s.owners).values(kind === "guest" ? { kind, expiresAt: new Date(Date.now() + day) } : { authSubject: `${randomUUID()}@quota.test` }).returning();
  return { id: row.id, kind, expiresAt: row.expiresAt };
}
const times = async (n: number, fn: () => Promise<unknown>) => { for (let i = 0; i < n; i++) await fn(); };

describe("guest sandbox quotas", () => {
  beforeAll(async () => {
    client = postgres(requireTestDatabaseUrl(), { max: 4, connect_timeout: 5, onnotice: () => {} }); db = drizzle(client, { schema: s }); ctx.db = db;
    await migrate(db, { migrationsFolder: "./drizzle" });
    program = `quota-${randomUUID()}`;
    await db.insert(s.programs).values({ code: program, name: "额度测试计划", kind: "hotel", pointsName: "测试积分" });
  });
  beforeEach(async () => { await client`TRUNCATE owners, audit_logs CASCADE`; });
  afterAll(async () => { ctx.db = undefined; if (client) { await client`TRUNCATE programs, owners, audit_logs CASCADE`; await client.end(); } });

  it("rejects at limit", async () => {
    const g = await actor("guest");
    await withOwner(g, () => times(5, () => createBookingPlan(planInput())));
    await expect(withOwner(g, () => createBookingPlan(planInput()))).rejects.toThrow("试用版已达上限：比价方案最多 5 个");
  });

  it("owner is unlimited", async () => {
    const o = await actor("owner");
    await withOwner(o, () => times(6, () => createBookingPlan(planInput())));
    expect((await client`SELECT count(*)::int AS n FROM booking_plans WHERE owner_id = ${o.id}`)[0].n).toBe(6);
  });

  it("quotes counted per plan", async () => {
    const g = await actor("guest");
    const [{ plan: a }, { plan: b }] = await withOwner(g, async () => [await createBookingPlan(planInput()), await createBookingPlan(planInput())]);
    await withOwner(g, () => times(20, () => addBookingQuote(a.id, quoteInput())));
    await withOwner(g, () => times(19, () => addBookingQuote(b.id, quoteInput())));
    const last = { ...quoteInput(), idempotencyKey: randomUUID() };
    await withOwner(g, () => addBookingQuote(b.id, last));
    await expect(withOwner(g, () => addBookingQuote(b.id, last))).resolves.toMatchObject({ idempotent: true });
    await expect(withOwner(g, () => addBookingQuote(a.id, quoteInput()))).rejects.toThrow("试用版已达上限：报价最多 20 个");
  });

  it("limits imports and saved scenarios", async () => {
    const g = await actor("guest");
    await withOwner(g, () => times(10, () => createQuoteImport({ inputType: "text", content: "示例酒店 上海 CNY 100" })));
    await expect(withOwner(g, () => createQuoteImport({ inputType: "text", content: "示例酒店 上海 CNY 100" }))).rejects.toThrow("试用版已达上限：导入草稿最多 10 个");
    const scenario = () => saveScenario({ name: "额度方案", calculatorType: "rate-comparison", inputSnapshot: { a: 1 }, result: { b: 2 } });
    await withOwner(g, () => times(20, scenario));
    await expect(withOwner(g, scenario)).rejects.toThrow("试用版已达上限：计算方案最多 20 个");
  });

  it("concurrent writes at the limit never overshoot", async () => {
    const g = await actor("guest");
    const burst = (n: number, fn: () => Promise<unknown>) => withOwner(g, () => Promise.allSettled(Array.from({ length: n }, fn)));
    const n = async (table: string) => (await client`SELECT count(*)::int AS n FROM ${client(table)} WHERE owner_id = ${g.id}`)[0].n;
    await withOwner(g, () => times(4, () => createBookingPlan(planInput())));
    await burst(6, () => createBookingPlan(planInput()));
    expect(await n("booking_plans")).toBe(5);
    await withOwner(g, () => times(9, () => createQuoteImport({ inputType: "text", content: "示例酒店 上海 CNY 100" })));
    await burst(6, () => createQuoteImport({ inputType: "text", content: "示例酒店 上海 CNY 100" }));
    expect(await n("booking_quote_imports")).toBe(10);
    const scenario = () => saveScenario({ name: "并发额度方案", calculatorType: "rate-comparison", inputSnapshot: { a: 1 }, result: { b: 2 } });
    await withOwner(g, () => times(19, scenario));
    await burst(6, scenario);
    expect(await n("saved_scenarios")).toBe(20);
  });

  it("guest booking writes skip the site-wide evidence backup lock; Owner writes keep it", async () => {
    const write = async (who: Actor) => withOwner(who, async () => {
      const { plan } = await createBookingPlan(planInput());
      const quote = await addBookingQuote(plan.id, quoteInput()) as { id: string } | { quote: { id: string } };
      await updateBookingPlan(plan.id, { notes: "改" });
      await deleteBookingQuote(plan.id, "quote" in quote ? quote.quote.id : quote.id);
      await deleteBookingPlan(plan.id);
    });
    ctx.lockCalls = 0; await write(await actor("guest")); expect(ctx.lockCalls).toBe(0);
    await write(await actor("owner")); expect(ctx.lockCalls).toBe(4);
  });

  it("guests cannot attach evidence to a quote", async () => {
    const g = await actor("guest");
    const { plan } = await withOwner(g, () => createBookingPlan(planInput()));
    await expect(withOwner(g, () => addBookingQuote(plan.id, { ...quoteInput(), evidencePath: `.private-evidence/${g.id}/x.png`, evidenceMime: "image/png", evidenceSize: 10 }))).rejects.toThrow("试用版未开放此功能");
  });

  it("limits point batches and transactions", async () => {
    const g = await actor("guest");
    const credit = () => addPoints({ programCode: program, source: "额度测试", points: "1000", idempotencyKey: randomUUID() });
    await withOwner(g, () => times(30, credit));
    await expect(withOwner(g, credit)).rejects.toThrow("试用版已达上限：积分批次最多 30 个");
    // 30 credits already wrote 30 ledger rows; 70 consumptions reach the 100-row cap.
    const consume = () => consumePoints({ programCode: program, points: "1", idempotencyKey: randomUUID() });
    await withOwner(g, () => times(70, consume));
    await expect(withOwner(g, consume)).rejects.toThrow("试用版已达上限：积分流水最多 100 个");
  });
});
