import { describe, expect, it } from "vitest";
import { compareBookingQuotes, historyChange, sameBookingConditions } from "@/modules/booking/calculation";
import { parsePointValue } from "@/modules/decision/math";

const base = (patch: Record<string, unknown> = {}) => ({ id: crypto.randomUUID(), ownerId: "owner", bookingPlanId: "plan", channel: "渠道 A", currency: "CNY", originalPriceMinor: 10000n, taxesMinor: 600n, feesMinor: 0n, discountMinor: 0n, pointsUsed: 0n, pointsEarned: 1000n, pointValueMicros: parsePointValue("0.02"), quotedAt: new Date("2026-10-29T10:00:00Z"), sourceUrl: null, evidencePath: null, evidenceMime: null, evidenceSize: null, roomType: "大床房", breakfast: "含早", cancellationPolicy: "入住前一天可取消", checkIn: new Date("2026-11-10T00:00:00Z"), checkOut: new Date("2026-11-11T00:00:00Z"), guests: 2, discountLabel: null, confirmedBenefits: [], notes: null, idempotencyKey: crypto.randomUUID(), createdAt: new Date(), updatedAt: new Date(), ...patch });

describe("booking decision", () => {
  it("reuses the deterministic effective-cost formula when assumptions are complete", () => {
    const result = compareBookingQuotes([base(), base({ id: crypto.randomUUID(), channel: "渠道 B", originalPriceMinor: 9800n, pointsUsed: 500n })]);
    expect(result.status).toBe("determinate");
    expect(result.recommendation).toBe("渠道 A");
    expect(result.quotes[0].cashMinor).toBe(10600n);
  });
  it("blocks a direct equivalent comparison when conditions differ", () => {
    const result = compareBookingQuotes([base(), base({ id: crypto.randomUUID(), breakfast: "不含早" })]);
    expect(result.comparable).toBe(false);
    expect(result.recommendation).toBeNull();
    expect(result.reasons[0]).toContain("不完全一致");
  });
  it("keeps unknown point valuation and return points explicit", () => {
    const result = compareBookingQuotes([base({ pointValueMicros: null, pointsEarned: null }), base({ id: crypto.randomUUID(), channel: "渠道 B", pointValueMicros: null, pointsEarned: null })]);
    expect(result.status).toBe("needs-review");
    expect(result.quotes.every((quote) => quote.effectiveCostMicros === null)).toBe(true);
  });
  it("only reports history changes for comparable snapshots", () => {
    const previous = base({ quotedAt: new Date("2026-10-28T10:00:00Z") });
    const current = base({ originalPriceMinor: 9000n });
    expect(historyChange(current, previous).direction).toBe("down");
    expect(sameBookingConditions(current, base({ breakfast: "不含早" }))).toBe(false);
    expect(historyChange(current, base({ breakfast: "不含早" })).comparable).toBe(false);
  });
});
