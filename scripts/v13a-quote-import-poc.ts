/**
 * TravelWise V1.3-A isolated PoC.
 *
 * This command is deliberately offline: it reads a user/provider-exported JSON
 * file, normalizes quote fields, builds a strict comparability key, and reports
 * which rows are safe to hand to the existing V1.2 quote flow. It never calls
 * an OTA, opens a browser, stores credentials, or writes the database.
 */
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { z } from "zod";

const rawQuoteSchema = z.object({
  provider: z.string().min(1).max(80),
  sourceUrl: z.string().url().nullable().optional().default(null),
  hotel: z.object({
    canonicalHotelKey: z.string().min(1).max(200).nullable().optional().default(null),
    providerHotelId: z.string().min(1).max(120).nullable().optional().default(null),
    name: z.string().min(1).max(240),
    city: z.string().min(1).max(120),
  }),
  stay: z.object({
    checkIn: z.string().date(),
    checkOut: z.string().date(),
    timeZone: z.string().min(1).max(80).default("Asia/Shanghai"),
    guests: z.coerce.number().int().min(1).max(20),
    rooms: z.coerce.number().int().min(1).max(20).default(1),
    childAges: z.array(z.coerce.number().int().min(0).max(17)).default([]),
  }),
  roomType: z.string().min(1).max(240),
  breakfast: z.string().min(1).max(160),
  cancellationPolicy: z.string().min(1).max(500),
  paymentType: z.enum(["prepay", "pay-at-hotel", "unknown"]).default("unknown"),
  access: z.enum(["public", "member", "coupon", "unknown"]).default("unknown"),
  evidence: z.enum(["url", "text", "screenshot", "api"]).default("text"),
  observedAt: z.string().datetime({ offset: true }),
  price: z.object({
    currency: z.string().regex(/^[A-Za-z]{3}$/),
    totalMinor: z.coerce.number().int().nonnegative(),
    originalMinor: z.coerce.number().int().nonnegative().nullable().optional().default(null),
    taxesMinor: z.coerce.number().int().nonnegative().nullable().optional().default(null),
    feesMinor: z.coerce.number().int().nonnegative().nullable().optional().default(null),
    discountMinor: z.coerce.number().int().nonnegative().nullable().optional().default(null),
    pointsUsed: z.coerce.number().int().nonnegative().default(0),
    pointsEarned: z.coerce.number().int().nonnegative().nullable().optional().default(null),
    taxesIncluded: z.boolean().nullable().optional().default(null),
    feesIncluded: z.boolean().nullable().optional().default(null),
  }),
});

type RawQuote = z.infer<typeof rawQuoteSchema>;

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.entries(value as Record<string, unknown>)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, item]) => `${JSON.stringify(key)}:${stableJson(item)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

function hash(value: unknown): string {
  return createHash("sha256").update(stableJson(value)).digest("hex");
}

function normalizedText(value: string): string {
  return value.trim().toLocaleLowerCase("zh-CN").replace(/\s+/g, " ");
}

function normalize(raw: RawQuote) {
  const warnings: string[] = [];
  const unknowns: string[] = [];
  const checkIn = new Date(`${raw.stay.checkIn}T00:00:00.000Z`);
  const checkOut = new Date(`${raw.stay.checkOut}T00:00:00.000Z`);
  if (checkOut <= checkIn) warnings.push("checkOut_not_after_checkIn");

  const price = raw.price;
  const originalMinor = price.originalMinor ?? price.totalMinor;
  const taxesMinor = price.taxesMinor ?? 0;
  const feesMinor = price.feesMinor ?? 0;
  const discountMinor = price.discountMinor ?? 0;
  const calculatedTotal = originalMinor + taxesMinor + feesMinor - discountMinor;
  if (price.originalMinor === null) unknowns.push("original_price_breakdown");
  if (price.taxesMinor === null || price.taxesIncluded === null) unknowns.push("taxes");
  if (price.feesMinor === null || price.feesIncluded === null) unknowns.push("fees");
  if (price.pointsEarned === null) unknowns.push("points_earned");
  if (raw.paymentType === "unknown") unknowns.push("payment_type");
  if (raw.access === "unknown") unknowns.push("access_scope");
  if (!raw.hotel.canonicalHotelKey) unknowns.push("hotel_identity");
  if (calculatedTotal !== price.totalMinor) warnings.push("price_components_do_not_sum_to_total");

  const hotelKey = raw.hotel.canonicalHotelKey ?? `${normalizedText(raw.hotel.city)}|${normalizedText(raw.hotel.name)}`;
  const comparability = {
    hotelKey,
    checkIn: raw.stay.checkIn,
    checkOut: raw.stay.checkOut,
    timeZone: raw.stay.timeZone,
    guests: raw.stay.guests,
    rooms: raw.stay.rooms,
    childAges: [...raw.stay.childAges].sort((a, b) => a - b),
    roomType: normalizedText(raw.roomType),
    breakfast: normalizedText(raw.breakfast),
    cancellationPolicy: normalizedText(raw.cancellationPolicy),
    paymentType: raw.paymentType,
    access: raw.access,
    currency: price.currency.toUpperCase(),
    taxesIncluded: price.taxesIncluded,
    feesIncluded: price.feesIncluded,
  };

  return {
    provider: raw.provider,
    channel: raw.provider,
    sourceUrl: raw.sourceUrl,
    evidence: raw.evidence,
    providerHotelId: raw.hotel.providerHotelId,
    hotelName: raw.hotel.name,
    city: raw.hotel.city,
    checkIn: raw.stay.checkIn,
    checkOut: raw.stay.checkOut,
    timeZone: raw.stay.timeZone,
    guests: raw.stay.guests,
    rooms: raw.stay.rooms,
    childAges: raw.stay.childAges,
    roomType: raw.roomType,
    breakfast: raw.breakfast,
    cancellationPolicy: raw.cancellationPolicy,
    paymentType: raw.paymentType,
    access: raw.access,
    currency: price.currency.toUpperCase(),
    totalPriceMinor: price.totalMinor,
    originalPriceMinor: originalMinor,
    taxesMinor,
    feesMinor,
    discountMinor,
    pointsUsed: price.pointsUsed,
    pointsEarned: price.pointsEarned,
    quotedAt: raw.observedAt,
    comparabilityKey: hash(comparability),
    comparability,
    warnings,
    unknowns,
    readyForV12Draft: warnings.length === 0 && unknowns.every((item) => !["hotel_identity", "taxes", "fees"].includes(item)),
  };
}

function reportPriceDrops(rows: ReturnType<typeof normalize>[]) {
  const grouped = new Map<string, ReturnType<typeof normalize>[]>();
  for (const row of rows) grouped.set(row.comparabilityKey, [...(grouped.get(row.comparabilityKey) ?? []), row]);
  const alerts: Array<{ provider: string; from: string; to: string; deltaMinor: number; reason: string }> = [];
  for (const group of grouped.values()) {
    const byProvider = new Map<string, ReturnType<typeof normalize>[]>();
    for (const row of group) byProvider.set(row.provider, [...(byProvider.get(row.provider) ?? []), row]);
    for (const [provider, items] of byProvider) {
      const ordered = [...items].sort((a, b) => a.quotedAt.localeCompare(b.quotedAt));
      for (let index = 1; index < ordered.length; index += 1) {
        const previous = ordered[index - 1];
        const current = ordered[index];
        if (current.totalPriceMinor < previous.totalPriceMinor && current.unknowns.length === 0 && previous.unknowns.length === 0) {
          alerts.push({ provider, from: previous.quotedAt, to: current.quotedAt, deltaMinor: current.totalPriceMinor - previous.totalPriceMinor, reason: "same comparability key and all critical fields known" });
        }
      }
    }
  }
  return alerts;
}

async function main() {
  const file = process.argv[2];
  if (!file) throw new Error("用法：node --import tsx scripts/v13a-quote-import-poc.ts <quotes.json>");
  const parsed = JSON.parse(await readFile(file, "utf8"));
  const raw = z.array(rawQuoteSchema).parse(parsed);
  const rows = raw.map(normalize);
  const groups = new Map<string, number>();
  for (const row of rows) groups.set(row.comparabilityKey, (groups.get(row.comparabilityKey) ?? 0) + 1);
  const output = {
    mode: "offline-poc",
    inputFile: file,
    note: "输出只用于评估导入与可比性；不会写入 TravelWise 数据库或调用外部服务。",
    summary: { inputRows: rows.length, comparableGroups: groups.size, readyForV12Draft: rows.filter((row) => row.readyForV12Draft).length },
    rows,
    priceDropCandidates: reportPriceDrops(rows),
  };
  process.stdout.write(`${JSON.stringify(output, null, 2)}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
