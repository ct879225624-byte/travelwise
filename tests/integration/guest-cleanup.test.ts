import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import postgres, { type Sql } from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import type { Database } from "@/db/client";
import * as s from "@/db/schema";
import { requireTestDatabaseUrl } from "@/shared/env";

const ctx = vi.hoisted(() => ({ db: undefined as Database | undefined }));
vi.mock("@/db/client", () => ({ getDatabase: () => { if (!ctx.db) throw new Error("Test database is not connected"); return ctx.db; } }));
vi.mock("@/modules/admin/auth", () => ({ getAdmin: async () => null }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
// The real lock opens its own connection from DATABASE_URL, which tests never set.
vi.mock("@/modules/booking/evidence-storage", async (original) => ({ ...(await original<object>()), withEvidenceBackupLock: <T>(fn: () => Promise<T>) => fn() }));

import { withOwner, type Actor } from "@/modules/personal/auth";
import { addPoints, createTask, saveScenario, upsertMembership } from "@/modules/personal/service";
import { addBookingQuote, createBookingPlan, createQuoteImport } from "@/modules/booking/service";
import { deleteGuestOwners, deleteOldAnalyticsEvents } from "@/modules/guest/cleanup";
import { listAuditLogs } from "@/modules/admin/service";

let client: Sql; let db: Database;
const day = 864e5;
const iso = (offsetDays: number) => new Date(Date.now() + offsetDays * day).toISOString();
// Every table that references owners (13) — counted per owner before and after cleanup.
const OWNED = ["booking_quotes", "booking_quote_imports", "booking_plans", "reward_records", "action_tasks", "point_transactions", "actions", "point_batches", "saved_scenarios", "opportunity_profiles", "personal_reminders", "wallets"] as const;
// actions / reward_records / opportunity_profiles need published promotions and are not guest-writable; still counted above.
const SEEDED = ["booking_quotes", "booking_quote_imports", "booking_plans", "action_tasks", "point_batches", "saved_scenarios", "personal_reminders", "wallets", "audit_logs"];

async function counts(ownerId: string) {
  const out: Record<string, number> = {};
  for (const table of OWNED) out[table] = Number((await client.unsafe(`SELECT count(*)::int AS n FROM ${table} WHERE owner_id = $1`, [ownerId]))[0].n);
  out.audit_logs = Number((await client`SELECT count(*)::int AS n FROM audit_logs WHERE actor_owner_id = ${ownerId}`)[0].n);
  out.owners = Number((await client`SELECT count(*)::int AS n FROM owners WHERE id = ${ownerId}`)[0].n);
  return out;
}

async function fill(actor: Actor, programCode: string) {
  await withOwner(actor, async () => {
    await upsertMembership({ programCode, membershipTier: "金卡" });
    await addPoints({ programCode, source: "清理测试", points: "1000", idempotencyKey: randomUUID(), expiryStatus: "known", expiresAt: iso(20) });
    await addPoints({ programCode, source: "清理测试", points: "500", idempotencyKey: randomUUID() });
    const { plan } = await createBookingPlan({ hotelName: "清理测试酒店", city: "上海", checkIn: iso(10), checkOut: iso(11), roomType: "大床房", guests: 2, breakfast: "含早", cancellationPolicy: "可取消" });
    await addBookingQuote(plan.id, { channel: "渠道 A", originalPrice: "500.00", quotedAt: iso(0), roomType: "大床房", breakfast: "含早", cancellationPolicy: "可取消", checkIn: iso(10), checkOut: iso(11), guests: 2 });
    await createQuoteImport({ inputType: "text", content: "示例酒店 上海 大床房 含早 CNY 500" });
    await createTask({ title: "清理测试任务" });
    await saveScenario({ name: "清理测试方案", calculatorType: "rate-comparison", inputSnapshot: { a: 1 }, result: { b: 2 }, idempotencyKey: randomUUID() });
  });
  await db.insert(s.personalReminders).values({ ownerId: actor.id, sourceKey: `cleanup-${randomUUID()}`, kind: "test", title: "清理测试提醒", detail: "仅测试", href: "/me", timeZone: "Asia/Hong_Kong" });
}

describe("expired guest cleanup", () => {
  beforeAll(async () => { client = postgres(requireTestDatabaseUrl(), { max: 4, connect_timeout: 5, onnotice: () => {} }); db = drizzle(client, { schema: s }); ctx.db = db; await migrate(db, { migrationsFolder: "./drizzle" }); });
  afterAll(async () => { ctx.db = undefined; if (client) { await client`TRUNCATE programs, owners, audit_logs, analytics_events CASCADE`; await client.end(); } });

  it("cleanup removes only expired guests", async () => {
    const [program] = await db.insert(s.programs).values({ code: `cleanup-${randomUUID()}`, name: "清理测试计划", kind: "hotel", pointsName: "测试积分" }).returning();
    const [ownerRow] = await db.insert(s.owners).values({ authSubject: `${randomUUID()}@cleanup.test` }).returning();
    const guest = async (offsetMs: number) => (await db.insert(s.owners).values({ kind: "guest", expiresAt: new Date(Date.now() + offsetMs) }).returning())[0];
    // Seed while unexpired, then move expiry into the past so services accept the writes.
    const [expiredA, expiredB, live] = [await guest(day), await guest(day), await guest(day)];
    const actors: Actor[] = [{ id: ownerRow.id, kind: "owner", expiresAt: null }, ...[expiredA, expiredB, live].map((g) => ({ id: g.id, kind: "guest" as const, expiresAt: g.expiresAt }))];
    for (const actor of actors) await fill(actor, program.code);
    await client`UPDATE owners SET expires_at = now() - interval '1 minute' WHERE id IN (${expiredA.id}, ${expiredB.id})`;

    const beforeOwner = await counts(ownerRow.id); const beforeLive = await counts(live.id);
    // Seeded tables must be non-empty for every party, or "count unchanged" would prove nothing.
    for (const id of [ownerRow.id, expiredA.id, live.id]) {
      const c = await counts(id);
      for (const table of SEEDED) expect(c[table], `${table} seeded`).toBeGreaterThan(0);
    }

    expect(await deleteGuestOwners(db, { expiredBefore: new Date() })).toEqual({ owners: 2 });

    expect(await counts(ownerRow.id)).toEqual(beforeOwner);
    expect(await counts(live.id)).toEqual(beforeLive);
    for (const gone of [expiredA.id, expiredB.id]) expect(Object.values(await counts(gone)).every((n) => n === 0)).toBe(true);
  });

  it("ownerIds path refuses non-guest", async () => {
    const [ownerRow] = await db.insert(s.owners).values({ authSubject: `${randomUUID()}@cleanup.test` }).returning();
    await db.insert(s.auditLogs).values({ actorOwnerId: ownerRow.id, operation: "test.keep", entityType: "owner", entityId: ownerRow.id, changedFields: [] });
    const before = await counts(ownerRow.id);
    expect(await deleteGuestOwners(db, { ownerIds: [ownerRow.id] })).toEqual({ owners: 0 });
    expect(await counts(ownerRow.id)).toEqual(before);
  });

  it("ownerIds path deletes an unexpired guest (used by reset)", async () => {
    const [g] = await db.insert(s.owners).values({ kind: "guest", expiresAt: new Date(Date.now() + day) }).returning();
    expect(await deleteGuestOwners(db, { ownerIds: [g.id] })).toEqual({ owners: 1 });
    expect((await counts(g.id)).owners).toBe(0);
  });

  it("respects the batch size", async () => {
    for (let i = 0; i < 3; i++) await db.insert(s.owners).values({ kind: "guest", expiresAt: new Date(Date.now() - 1000) });
    expect(await deleteGuestOwners(db, { expiredBefore: new Date() }, 2)).toEqual({ owners: 2 });
    expect(await deleteGuestOwners(db, { expiredBefore: new Date() }, 2)).toEqual({ owners: 1 });
  });

  it("admin audit list hides guest-produced rows", async () => {
    const [ownerRow] = await db.insert(s.owners).values({ authSubject: `${randomUUID()}@cleanup.test` }).returning();
    const [g] = await db.insert(s.owners).values({ kind: "guest", expiresAt: new Date(Date.now() + day) }).returning();
    const op = `audit-${randomUUID()}`;
    await db.insert(s.auditLogs).values([
      { actorOwnerId: ownerRow.id, operation: op, entityType: "owner", entityId: ownerRow.id, changedFields: [] },
      { actorOwnerId: g.id, operation: op, entityType: "guest", entityId: g.id, changedFields: [] },
      { actor: "admin@test.local", operation: op, entityType: "system", entityId: ownerRow.id, changedFields: [] },
    ]);
    const shown = (await listAuditLogs()).filter((row) => row.operation === op).map((row) => row.entityType).sort();
    expect(shown).toEqual(["owner", "system"]);
  });

  it("deletes events older than 180 days", async () => {
    const now = new Date(); const sessionId = randomUUID();
    await db.insert(s.analyticsEvents).values([
      { sessionId, actor: "anonymous", event: "home_view", occurredAt: new Date(now.getTime() - 181 * day) },
      { sessionId, actor: "anonymous", event: "case_view", occurredAt: new Date(now.getTime() - 179 * day) },
    ]);
    expect(await deleteOldAnalyticsEvents(db, new Date(now.getTime() - 180 * day))).toBe(1);
    const left = await client`SELECT event FROM analytics_events WHERE session_id = ${sessionId}`;
    expect(left.map((r) => r.event)).toEqual(["case_view"]);
  });
});
