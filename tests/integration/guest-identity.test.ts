import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import postgres, { type Sql } from "postgres";
import { eq, sql, TransactionRollbackError } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import type { Database } from "@/db/client";
import * as s from "@/db/schema";
import { requireTestDatabaseUrl } from "@/shared/env";

// Only the request boundary (cookies, admin session) and the connection are
// substituted; identity resolution runs the real code against PostgreSQL.
const ctx = vi.hoisted(() => ({ db: undefined as Database | undefined, admin: null as { email: string } | null, cookie: undefined as string | undefined }));
vi.mock("@/db/client", () => ({ getDatabase: () => { if (!ctx.db) throw new Error("Test database is not connected"); return ctx.db; } }));
vi.mock("@/modules/admin/auth", () => ({ getAdmin: async () => ctx.admin }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (name: string) => name === "tw_guest" && ctx.cookie !== undefined ? { name, value: ctx.cookie } : undefined }) }));

import { getOwner, requireOwner, withOwner, PersonalUnauthorizedError, type Actor } from "@/modules/personal/auth";
import { signGuestCookie } from "@/modules/guest/cookie";

const SECRET = "integration-guest-secret";
let client: Sql; let db: Database; let previousSecret: string | undefined;
const created: string[] = [];
const day = 864e5;
async function guestRow(expiresAt = new Date(Date.now() + day)) {
  const [row] = await db.insert(s.owners).values({ kind: "guest", expiresAt }).returning();
  created.push(row.id); return row;
}
const cookieFor = (id: string, expiresAt = new Date(Date.now() + day)) => signGuestCookie(id, expiresAt, SECRET);

describe("guest identity resolution", () => {
  beforeAll(async () => {
    previousSecret = process.env.AUTH_SECRET; process.env.AUTH_SECRET = SECRET;
    client = postgres(requireTestDatabaseUrl(), { max: 4, connect_timeout: 5, onnotice: () => {} });
    db = drizzle(client, { schema: s }); await migrate(db, { migrationsFolder: "./drizzle" }); ctx.db = db;
  });
  afterAll(async () => {
    if (previousSecret === undefined) delete process.env.AUTH_SECRET; else process.env.AUTH_SECRET = previousSecret;
    if (client) { for (const id of created) await client`DELETE FROM owners WHERE id = ${id}`.catch(() => {}); await client`DELETE FROM owners WHERE auth_subject LIKE 'guest-identity-%@test.local'`.catch(() => {}); await client.end(); }
  });
  beforeEach(() => { ctx.admin = null; ctx.cookie = undefined; process.env.AUTH_SECRET = SECRET; });

  it("resolves a live guest from a signed cookie", async () => {
    const row = await guestRow(); ctx.cookie = cookieFor(row.id);
    expect(await getOwner()).toEqual({ id: row.id, kind: "guest", expiresAt: row.expiresAt });
    expect((await requireOwner()).kind).toBe("guest");
  });

  it("returns null for anonymous visitors and requireOwner throws unauthorized", async () => {
    expect(await getOwner()).toBeNull();
    await expect(requireOwner()).rejects.toBeInstanceOf(PersonalUnauthorizedError);
  });

  it("admin session wins over guest cookie", async () => {
    const row = await guestRow(); ctx.cookie = cookieFor(row.id);
    const email = `guest-identity-${randomUUID()}@test.local`; ctx.admin = { email };
    const actor = await getOwner();
    const [adminRow] = await db.select().from(s.owners).where(eq(s.owners.authSubject, email));
    expect(adminRow.kind).toBe("owner");
    expect(actor).toEqual({ id: adminRow.id, kind: "owner", expiresAt: null });
    expect(await getOwner()).toEqual(actor);
  });

  it("verifies signature but rejects deleted guest", async () => {
    const row = await guestRow(); ctx.cookie = cookieFor(row.id);
    expect((await getOwner())?.id).toBe(row.id);
    await client`DELETE FROM owners WHERE id = ${row.id}`;
    expect(await getOwner()).toBeNull();
  });

  it("rejects expired guest row even when the cookie is still valid", async () => {
    const row = await guestRow(); ctx.cookie = cookieFor(row.id);
    await client`UPDATE owners SET expires_at = now() - interval '1 second' WHERE id = ${row.id}`;
    expect(await getOwner()).toBeNull();
  });

  it("rejects an owner-kind row placed in a validly signed guest cookie", async () => {
    const [ownerRow] = await db.insert(s.owners).values({ authSubject: `guest-identity-${randomUUID()}@test.local` }).returning();
    ctx.cookie = cookieFor(ownerRow.id);
    expect(await getOwner()).toBeNull();
  });

  it("requires kind='guest' even if an owner row carried a future expiry", async () => {
    // The CHECK constraint normally keeps owner rows' expires_at NULL, which would hide a missing kind
    // predicate. Drop it inside a rolled-back transaction so only the kind check can reject the row.
    let resolved: Actor | null | undefined;
    await db.transaction(async (tx) => {
      await tx.execute(sql`ALTER TABLE owners DROP CONSTRAINT owner_guest_expiry`);
      const [ownerRow] = await tx.insert(s.owners).values({ kind: "owner", authSubject: `guest-identity-${randomUUID()}@test.local`, expiresAt: new Date(Date.now() + day) }).returning();
      ctx.cookie = cookieFor(ownerRow.id); ctx.db = tx as unknown as Database;
      try { resolved = await getOwner(); } finally { ctx.db = db; }
      tx.rollback();
    }).catch((error: unknown) => { if (!(error instanceof TransactionRollbackError)) throw error; });
    expect(resolved).toBeNull();
    const [constraint] = await client`SELECT 1 AS ok FROM pg_constraint WHERE conname = 'owner_guest_expiry'`;
    expect(constraint?.ok).toBe(1);
  });

  it("rejects cookies signed with another secret, and fails closed without AUTH_SECRET", async () => {
    const row = await guestRow();
    ctx.cookie = signGuestCookie(row.id, new Date(Date.now() + day), "other-secret");
    expect(await getOwner()).toBeNull();
    ctx.cookie = cookieFor(row.id);
    delete process.env.AUTH_SECRET;
    expect(await getOwner()).toBeNull();
    process.env.AUTH_SECRET = "";
    expect(await getOwner()).toBeNull();
  });

  it("withOwner overrides resolution", async () => {
    const a: Actor = { id: randomUUID(), kind: "guest", expiresAt: new Date(Date.now() + day) };
    ctx.admin = { email: `guest-identity-${randomUUID()}@test.local` };
    expect(await withOwner(a, () => getOwner())).toBe(a);
    expect(await withOwner(a, () => requireOwner())).toBe(a);
    expect((await getOwner())?.kind).toBe("owner");
  });
});
