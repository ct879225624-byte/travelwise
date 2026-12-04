import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

// Guest writes are deny-by-default: only these personal routes may pass
// `allowGuest: true` to ownerApi(). Changing this list is a security decision.
const WHITELIST = [
  "bookings/route.ts",
  "bookings/[id]/route.ts",
  "bookings/[id]/quotes/route.ts",
  "bookings/[id]/quotes/[quoteId]/route.ts",
  "bookings/imports/route.ts",
  "bookings/imports/[importId]/route.ts",
  "bookings/[id]/imports/[importId]/quote/route.ts",
  "membership/route.ts",
  "points/route.ts",
  "scenarios/route.ts",
  "scenarios/[id]/route.ts",
  "summary/route.ts",
  "reminders/[id]/route.ts",
].sort();
const FORBIDDEN_PREFIXES = ["bookings/[id]/evidence/", "actions/", "tasks/", "rewards/", "qualification/", "opportunities/"];
const METHODS = "GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS";

const root = join(process.cwd(), "src/app/api/personal");
function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => entry.isDirectory() ? walk(join(dir, entry.name)) : entry.name === "route.ts" ? [join(dir, entry.name)] : []);
}
const routes = walk(root).map((file) => ({ path: relative(root, file).replaceAll("\\", "/"), source: readFileSync(file, "utf8") })).sort((a, b) => a.path.localeCompare(b.path));

describe("personal API guest whitelist", () => {
  it("finds the personal routes", () => expect(routes.length).toBeGreaterThanOrEqual(WHITELIST.length + FORBIDDEN_PREFIXES.length));

  it("every exported HTTP method authenticates through ownerApi()", () => {
    for (const { path, source } of routes) {
      // Only `export async function METHOD` is analysed; any other export form would escape this check.
      expect(source, path).not.toMatch(new RegExp(`export\\s+(const|let|var)\\s+(${METHODS})\\b`));
      expect(source, path).not.toMatch(/export\s*\{/);
      const parts = source.split(new RegExp(`(?=export\\s+async\\s+function\\s+(?:${METHODS})\\b)`)).slice(1);
      expect(parts.length, path).toBeGreaterThan(0);
      for (const part of parts) expect(part, `${path}: ${part.slice(0, 40)}`).toContain("ownerApi(");
    }
  });

  it("only the whitelisted files allow guests", () => {
    expect(routes.filter((r) => r.source.includes("allowGuest: true")).map((r) => r.path)).toEqual(WHITELIST);
    expect(routes.filter((r) => r.source.includes("allowGuest")).map((r) => r.path)).toEqual(WHITELIST);
  });

  it("whitelisted files allow guests on every ownerApi() call", () => {
    for (const { path, source } of routes.filter((r) => WHITELIST.includes(r.path))) {
      const calls = source.match(/ownerApi\([^)]*\)/g) ?? [];
      expect(calls.length, path).toBeGreaterThan(0);
      for (const call of calls) expect(call, path).toMatch(/^ownerApi\(request(, (true|false))?, \{ allowGuest: true \}\)$/);
    }
  });

  it("sensitive areas never mention allowGuest", () => {
    for (const { path, source } of routes.filter((r) => FORBIDDEN_PREFIXES.some((p) => r.path.startsWith(p)))) expect(source, path).not.toContain("allowGuest");
    expect(routes.filter((r) => FORBIDDEN_PREFIXES.some((p) => r.path.startsWith(p))).length).toBeGreaterThanOrEqual(FORBIDDEN_PREFIXES.length);
  });

  it("evidence upload checks ownerApi() before requireOwner()", () => {
    const source = routes.find((r) => r.path === "bookings/[id]/evidence/route.ts")!.source;
    expect(source.indexOf("ownerApi(request, true)")).toBeGreaterThan(-1);
    expect(source.indexOf("ownerApi(request, true)")).toBeLessThan(source.indexOf("requireOwner()"));
  });
});
