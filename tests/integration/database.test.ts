import { afterAll, beforeAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { requireTestDatabaseUrl } from "@/shared/env";

if (!process.env.TEST_DATABASE_URL) {
  describe("PostgreSQL migration contract", () => {
    it("BLOCKED: TEST_DATABASE_URL is required", () => {
      throw new Error("BLOCKED: TEST_DATABASE_URL is required; start the dedicated PostgreSQL test database before running npm run test:db.");
    });
  });
} else describe("PostgreSQL migration contract", () => {
  let client: ReturnType<typeof postgres>;
  beforeAll(async () => {
    client = postgres(requireTestDatabaseUrl(), { max: 1, connect_timeout: 5, connection: { timezone: "UTC" } });
    await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
  });
  afterAll(async () => { await client?.end(); });

  it("creates the public intelligence tables and constraints", async () => {
    const tables = await client`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('programs', 'promotions', 'rule_versions', 'evidence') ORDER BY table_name`;
    expect(tables.map((row) => row.table_name)).toEqual(["evidence", "programs", "promotions", "rule_versions"]);
    const checks = await client`SELECT constraint_name FROM information_schema.check_constraints WHERE constraint_name IN ('promotion_valid_range', 'point_amounts_valid', 'promotion_demo_title')`;
    expect(checks.length).toBe(3);
  });
});
