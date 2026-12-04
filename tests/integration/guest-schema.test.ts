import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import postgres, { type Sql } from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import type { Database } from "@/db/client";
import * as s from "@/db/schema";
import { requireTestDatabaseUrl } from "@/shared/env";

let client: Sql; let db: Database;

describe("guest owner kind and analytics schema", () => {
  beforeAll(async () => { client = postgres(requireTestDatabaseUrl(), { max: 4, connect_timeout: 5, onnotice: () => {} }); db = drizzle(client, { schema: s }); await migrate(db, { migrationsFolder: "./drizzle" }); });
  afterAll(async () => { if (client) { await client`TRUNCATE owners, analytics_events CASCADE`.catch(() => {}); await client.end(); } });
  it("rejects guest without expiry and owner with expiry", async () => {
    await expect(db.insert(s.owners).values({ kind: "guest" })).rejects.toMatchObject({ cause: { constraint_name: "owner_guest_expiry" } });
    await expect(db.insert(s.owners).values({ kind: "owner", authSubject: `${randomUUID()}@t.local`, expiresAt: new Date() })).rejects.toMatchObject({ cause: { constraint_name: "owner_guest_expiry" } });
    const [g] = await db.insert(s.owners).values({ kind: "guest", expiresAt: new Date(Date.now() + 864e5) }).returning();
    expect(g.authSubject).toBeNull();
  });
  it("defaults existing owners to kind owner", async () => {
    const [o] = await db.insert(s.owners).values({ authSubject: `${randomUUID()}@t.local` }).returning();
    expect(o.kind).toBe("owner");
  });
  it("stores analytics events", async () => {
    const [e] = await db.insert(s.analyticsEvents).values({ sessionId: randomUUID(), actor: "anonymous", event: "home_view" }).returning();
    expect(e.occurredAt).toBeInstanceOf(Date);
  });
});
