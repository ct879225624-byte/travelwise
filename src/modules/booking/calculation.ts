import { compareOfferQuotes } from "@/modules/decision";
import type { OfferQuote } from "@/modules/decision";
import { formatMicros, formatMinor, moneyToMicros, pointsValue } from "@/modules/decision/math";
import type { bookingQuotes, bookingPlans } from "@/db/schema";

type StoredBookingQuoteRow = typeof bookingQuotes.$inferSelect;
export type BookingQuoteRow = Omit<StoredBookingQuoteRow, "importId" | "hotelKey" | "bedType" | "taxesIncluded" | "feesIncluded" | "paymentType" | "accessScope" | "comparabilityKey" | "comparabilityStatus"> & Partial<Pick<StoredBookingQuoteRow, "importId" | "hotelKey" | "bedType" | "taxesIncluded" | "feesIncluded" | "paymentType" | "accessScope" | "comparabilityKey" | "comparabilityStatus">>;
export type BookingPlanRow = typeof bookingPlans.$inferSelect;

export type BookingComparison = {
  status: "determinate" | "needs-review" | "incomplete";
  quotes: Array<BookingQuoteRow & { cashMinor: bigint; effectiveCostMicros: bigint | null; reasons: string[]; comparable: boolean }>;
  comparable: boolean;
  reasons: string[];
  recommendation: string | null;
  formula: string;
};

function cashMinor(quote: BookingQuoteRow) { return quote.originalPriceMinor + quote.taxesMinor + quote.feesMinor - quote.discountMinor; }
function asOffer(quote: BookingQuoteRow): OfferQuote {
  return { id: quote.id, label: quote.channel, cashMinor: cashMinor(quote), taxesMinor: quote.taxesMinor, pointsSpent: quote.pointsUsed, pointsEarned: quote.pointsEarned, cancellation: quote.cancellationPolicy, breakfast: quote.breakfast, benefits: quote.confirmedBenefits.join("、"), eligibility: "meets-known-conditions" };
}

export function sameBookingConditions(a: BookingQuoteRow, b: BookingQuoteRow) {
  if (a.comparabilityStatus === "strict" || b.comparabilityStatus === "strict") return a.comparabilityStatus === "strict" && b.comparabilityStatus === "strict" && Boolean(a.comparabilityKey) && a.comparabilityKey === b.comparabilityKey;
  if (a.comparabilityStatus === "partial" || a.comparabilityStatus === "insufficient" || b.comparabilityStatus === "partial" || b.comparabilityStatus === "insufficient") return false;
  return a.currency === b.currency && a.roomType === b.roomType && a.breakfast === b.breakfast && a.cancellationPolicy === b.cancellationPolicy && a.checkIn.getTime() === b.checkIn.getTime() && a.checkOut.getTime() === b.checkOut.getTime() && a.guests === b.guests;
}

export function compareBookingQuotes(rows: BookingQuoteRow[]): BookingComparison {
  if (rows.length < 2) return { status: "incomplete", quotes: rows.map((q) => ({ ...q, cashMinor: cashMinor(q), effectiveCostMicros: null, reasons: ["至少需要两份报价才能比较"], comparable: false })), comparable: false, reasons: ["至少需要两份报价才能比较"], recommendation: null, formula: "有效成本 = 实际现金支付 + 积分机会成本 − 预计返积分价值" };
  const first = rows[0];
  const comparable = rows.every((q) => sameBookingConditions(first, q));
  const reasons: string[] = [];
  if (!comparable) reasons.push("报价的酒店身份、入住条件、房型、早餐、税费、退改或支付条件不完全一致，不能视为等价方案");
  const values = rows.map((q) => q.pointValueMicros).filter((v): v is bigint => v !== null);
  const commonValue = values.length === rows.length && values.every((v) => v === values[0]) ? values[0] : null;
  if (!commonValue) reasons.push("积分估值未统一确认；有效成本只能显示为未知或按不同假设分别阅读");
  if (rows.some((q) => q.pointsEarned === null)) reasons.push("至少一份报价的预计返积分未知，不能确认完整有效成本");
  const effective = commonValue && rows.every((q) => q.pointsEarned !== null) ? compareOfferQuotes({ pointValueMicros: commonValue, quotes: rows.map(asOffer) }) : null;
  if (effective?.reasons.length) reasons.push(...effective.reasons);
  const decorated = rows.map((q, index) => ({ ...q, cashMinor: cashMinor(q), effectiveCostMicros: effective?.quotes[index].economicCostMicros ?? null, reasons: [...reasons], comparable }));
  const sorted = decorated.filter((q): q is typeof q & { effectiveCostMicros: bigint } => q.effectiveCostMicros !== null).sort((a, b) => a.effectiveCostMicros < b.effectiveCostMicros ? -1 : a.effectiveCostMicros > b.effectiveCostMicros ? 1 : 0);
  return { status: reasons.length ? "needs-review" : "determinate", quotes: decorated, comparable, reasons: [...new Set(reasons)], recommendation: reasons.length || !sorted[0] ? null : sorted[0].channel, formula: "有效成本 = 实际现金支付 + 积分消耗 × 积分估值 − 预计返积分 × 积分估值；返积分未确认时不作为已实现收益" };
}

export function quoteExplanation(quote: BookingQuoteRow, pointValueMicros = quote.pointValueMicros) {
  const cash = cashMinor(quote);
  const unknown: string[] = [];
  if (quote.pointsEarned === null) unknown.push("预计返积分未知");
  if (pointValueMicros === null) unknown.push("积分估值未知");
  const effectiveCostMicros = quote.pointsEarned !== null && pointValueMicros !== null ? moneyToMicros(cash) + pointsValue(quote.pointsUsed - quote.pointsEarned, pointValueMicros) : null;
  return { cashMinor: cash, cashLabel: `${quote.currency} ${formatMinor(cash)}`, pointsUsed: quote.pointsUsed, pointsEarned: quote.pointsEarned, pointValueMicros, effectiveCostMicros, effectiveLabel: effectiveCostMicros === null ? "未知" : `${quote.currency} ${formatMicros(effectiveCostMicros)}`, unknown };
}

export function historyChange(current: BookingQuoteRow, previous: BookingQuoteRow | undefined) {
  if (!previous || !sameBookingConditions(current, previous)) return { comparable: false, direction: "unknown" as const, deltaMinor: null, detail: "没有上一份可比报价" };
  const deltaMinor = cashMinor(current) - cashMinor(previous);
  return { comparable: true, direction: deltaMinor > 0n ? "up" as const : deltaMinor < 0n ? "down" as const : "same" as const, deltaMinor, detail: deltaMinor === 0n ? "现金总额未变化" : `现金总额${deltaMinor > 0n ? "上升" : "下降"} ${formatMinor(deltaMinor < 0n ? -deltaMinor : deltaMinor)} ${current.currency}` };
}
