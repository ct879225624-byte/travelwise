import { describe, expect, it } from "vitest";
import { formatInstant, instantSchema, timeZoneSchema } from "@/shared/time";

describe("timezone aware instants", () => {
  it("requires an explicit offset and accepts IANA zones", () => {
    expect(instantSchema.parse("2026-01-01T00:00:00+08:00")).toContain("+08:00");
    expect(() => instantSchema.parse("2026-01-01T00:00:00")).toThrow();
    expect(timeZoneSchema.parse("Asia/Shanghai")).toBe("Asia/Shanghai");
    expect(() => timeZoneSchema.parse("Not/AZone")).toThrow();
  });

  it("formats the same instant in the record's zone", () => {
    expect(formatInstant("2026-01-01T00:00:00Z", "Asia/Shanghai")).toContain("08:00");
  });
});
