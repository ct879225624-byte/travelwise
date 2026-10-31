import { z } from "zod";
import { minorAmountSchema, parseMinor, parsePointValue, parsePoints, pointValueSchema, pointsSchema } from "@/modules/decision/math";

export const bookingStatuses = ["watching", "draft", "booked", "abandoned", "cancelled"] as const;
export type BookingStatus = typeof bookingStatuses[number];

const dateTime = z.string().datetime({ offset: true });
const nonEmpty = (max: number) => z.string().trim().min(1).max(max);
const bookingPlanFields = z.object({
  hotelName: nonEmpty(160), city: nonEmpty(120), checkIn: dateTime, checkOut: dateTime,
  roomType: nonEmpty(160), guests: z.number().int().min(1).max(20), breakfast: nonEmpty(160),
  cancellationPolicy: nonEmpty(500), currency: z.string().trim().regex(/^[A-Z]{3}$/).default("CNY"),
  status: z.enum(bookingStatuses).default("watching"), targetPrice: minorAmountSchema.nullable().optional(),
  plannedBookAt: dateTime.nullable().optional(), nextCheckAt: dateTime.nullable().optional(), notes: z.string().max(2000).nullable().optional(),
  idempotencyKey: z.string().trim().min(1).max(160).optional(),
});
export const bookingPlanInputSchema = bookingPlanFields.superRefine((value, ctx) => { if (new Date(value.checkOut) <= new Date(value.checkIn)) ctx.addIssue({ code: "custom", path: ["checkOut"], message: "离店时间必须晚于入住时间" }); });

export const bookingPlanPatchSchema = bookingPlanFields.partial().extend({
  actualBookedPrice: minorAmountSchema.nullable().optional(), actualBookedCurrency: z.string().trim().regex(/^[A-Z]{3}$/).nullable().optional(),
  bookedQuoteId: z.string().uuid().nullable().optional(), bookedAt: dateTime.nullable().optional(),
}).superRefine((value, ctx) => { if (value.checkIn && value.checkOut && new Date(value.checkOut) <= new Date(value.checkIn)) ctx.addIssue({ code: "custom", path: ["checkOut"], message: "离店时间必须晚于入住时间" }); });

export const bookingQuoteInputSchema = z.object({
  channel: nonEmpty(120), currency: z.string().trim().regex(/^[A-Z]{3}$/).default("CNY"),
  originalPrice: minorAmountSchema, taxes: minorAmountSchema.default("0.00"), fees: minorAmountSchema.default("0.00"), discount: minorAmountSchema.default("0.00"),
  pointsUsed: pointsSchema.default("0"), pointsEarned: pointsSchema.nullable().optional(), pointValue: pointValueSchema.nullable().optional(),
  quotedAt: dateTime, sourceUrl: z.string().trim().url().max(2000).nullable().optional(), evidencePath: z.string().max(500).nullable().optional(), evidenceMime: z.enum(["image/png", "image/jpeg", "image/webp", "image/gif"]).nullable().optional(), evidenceSize: z.number().int().positive().max(4 * 1024 * 1024).nullable().optional(),
  roomType: nonEmpty(160), breakfast: nonEmpty(160), cancellationPolicy: nonEmpty(500), checkIn: dateTime, checkOut: dateTime, guests: z.number().int().min(1).max(20),
  importId: z.string().uuid().nullable().optional(), hotelKey: z.string().trim().max(240).nullable().optional(), bedType: z.string().trim().max(120).nullable().optional(),
  taxesIncluded: z.boolean().nullable().optional(), feesIncluded: z.boolean().nullable().optional(), paymentType: z.enum(["prepay", "pay-at-hotel", "guarantee", "unknown"]).default("unknown"),
  accessScope: z.enum(["public", "member", "coupon", "corporate", "unknown"]).default("unknown"), comparabilityKey: z.string().trim().max(128).nullable().optional(),
  comparabilityStatus: z.enum(["legacy", "strict", "partial", "insufficient"]).default("legacy"),
  discountLabel: z.string().trim().max(160).nullable().optional(), confirmedBenefits: z.array(z.string().trim().min(1).max(160)).max(30).default([]), notes: z.string().max(2000).nullable().optional(), idempotencyKey: z.string().trim().min(1).max(160).optional(),
}).superRefine((value, ctx) => {
  if (new Date(value.checkOut) <= new Date(value.checkIn)) ctx.addIssue({ code: "custom", path: ["checkOut"], message: "离店时间必须晚于入住时间" });
  if (value.evidencePath && (!value.evidenceMime || !value.evidenceSize)) ctx.addIssue({ code: "custom", path: ["evidencePath"], message: "私有截图证据缺少格式或大小信息" });
  if (value.currency !== "CNY" && value.currency === "") ctx.addIssue({ code: "custom", path: ["currency"], message: "报价币种不能为空" });
});

export type BookingPlanInput = z.output<typeof bookingPlanInputSchema>;
export type BookingQuoteInput = z.output<typeof bookingQuoteInputSchema>;

export function bookingMoney(input: { originalPrice: string; taxes: string; fees: string; discount: string }) {
  const total = parseMinor(input.originalPrice) + parseMinor(input.taxes) + parseMinor(input.fees) - parseMinor(input.discount);
  if (total < 0n) throw new Error("优惠不能超过房价、税费和附加费用合计");
  return total;
}

export function bookingPointValue(value: string | null | undefined) { return value == null ? null : parsePointValue(value); }
export function bookingPoints(value: string | null | undefined) { return value == null ? null : parsePoints(value); }
