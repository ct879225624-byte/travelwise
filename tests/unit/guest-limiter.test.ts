import { describe, expect, it } from "vitest";
import { clientIp, createIpLimiter } from "@/modules/guest/limiter";

describe("guest start limiter", () => {
  it("limiter reserves before creation", () => {
    const limiter = createIpLimiter(5, 3600e3); const t = 1_000_000;
    const results = Array.from({ length: 6 }, () => limiter.consume("1.1.1.1", t));
    expect(results).toEqual([true, true, true, true, true, false]);
  });
  it("keeps IPs independent", () => {
    const limiter = createIpLimiter(1, 3600e3);
    expect(limiter.consume("1.1.1.1", 0)).toBe(true);
    expect(limiter.consume("2.2.2.2", 0)).toBe(true);
    expect(limiter.consume("1.1.1.1", 0)).toBe(false);
  });
  it("recovers after the window", () => {
    const limiter = createIpLimiter(1, 1000);
    expect(limiter.consume("1.1.1.1", 0)).toBe(true);
    expect(limiter.consume("1.1.1.1", 999)).toBe(false);
    expect(limiter.consume("1.1.1.1", 1000)).toBe(true);
  });
  it("reads the first forwarded address or falls back to unknown", () => {
    expect(clientIp(new Request("http://x/", { headers: { "x-forwarded-for": " 203.0.113.9 , 10.0.0.1" } }))).toBe("203.0.113.9");
    expect(clientIp(new Request("http://x/"))).toBe("unknown");
  });
});
