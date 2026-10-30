import "server-only";
import { and, asc, count, desc, eq, isNotNull, sql } from "drizzle-orm";
import { lstat, unlink } from "node:fs/promises";
import path from "node:path";
import { getDatabase, type Database } from "@/db/client";
import { auditLogs, bookingPlans, bookingQuotes, owners, personalReminders } from "@/db/schema";
import { requireOwner } from "@/modules/personal/auth";
import { bookingPlanInputSchema, bookingPlanPatchSchema, bookingQuoteInputSchema } from "./types";

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
const MAX_EVIDENCE_FILES_PER_OWNER = 200;
const MAX_EVIDENCE_BYTES_PER_OWNER = 200 * 4 * 1024 * 1024;
function d(value?: string | null) { return value ? new Date(value) : null; }
function ownerLock(tx: Tx, ownerId: string) { return tx.select({ id: owners.id }).from(owners).where(eq(owners.id, ownerId)).for("update"); }
async function audit(tx: Tx, ownerId: string, operation: string, entityType: string, entityId: string, changedFields: string[]) { await tx.insert(auditLogs).values({ actorOwnerId: ownerId, operation, entityType, entityId, changedFields }); }
function planValues(ownerId: string, value: ReturnType<typeof bookingPlanInputSchema.parse>, idempotencyKey: string) {
  return { ownerId, hotelName: value.hotelName, city: value.city, checkIn: new Date(value.checkIn), checkOut: new Date(value.checkOut), roomType: value.roomType, guests: value.guests, breakfast: value.breakfast, cancellationPolicy: value.cancellationPolicy, currency: value.currency, status: value.status, targetPriceMinor: value.targetPrice == null ? null : minor(value.targetPrice), plannedBookAt: d(value.plannedBookAt), nextCheckAt: d(value.nextCheckAt), notes: value.notes ?? null, idempotencyKey };
}
function minor(value: string | null | undefined) { if (value == null) return null; const [whole, fraction = ""] = value.split("."); return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0")); }
function evidenceAbsolute(ownerId: string, value: string) {
  const normalized = value.replaceAll("\\", "/"); const prefix = `.private-evidence/${ownerId}/`; const filename = normalized.startsWith(prefix) ? normalized.slice(prefix.length) : "";
  if (!/^[0-9a-f-]{36}\.(png|jpg|webp|gif)$/i.test(filename)) throw new Error("私有截图证据路径无效");
  return path.join(process.cwd(), ".private-evidence", ownerId, filename);
}
async function removeEvidence(ownerId: string, storedPaths: Array<string | null>) {
  await Promise.all(storedPaths.filter((value): value is string => Boolean(value)).map(async (value) => { try { await unlink(evidenceAbsolute(ownerId, value)); } catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; } }));
}

export async function listBookingPlans() {
  const owner = await requireOwner(); const db = getDatabase();
  const plans = await db.select().from(bookingPlans).where(eq(bookingPlans.ownerId, owner.id)).orderBy(desc(bookingPlans.updatedAt));
  const quotes = plans.length ? await db.select().from(bookingQuotes).where(eq(bookingQuotes.ownerId, owner.id)).orderBy(asc(bookingQuotes.quotedAt)) : [];
  return plans.map((plan) => ({ ...plan, quotes: quotes.filter((quote) => quote.bookingPlanId === plan.id) }));
}

export async function getBookingPlan(id: string) {
  const owner = await requireOwner(); const db = getDatabase();
  const plan = (await db.select().from(bookingPlans).where(and(eq(bookingPlans.id, id), eq(bookingPlans.ownerId, owner.id))).limit(1))[0];
  if (!plan) throw new Error("酒店方案不存在");
  const quotes = await db.select().from(bookingQuotes).where(and(eq(bookingQuotes.bookingPlanId, id), eq(bookingQuotes.ownerId, owner.id))).orderBy(asc(bookingQuotes.quotedAt));
  return { ...plan, quotes };
}

export async function bookingEvidence(id: string, quoteId: string) {
  const owner = await requireOwner();
  const plan = await getBookingPlan(id);
  const quote = plan.quotes.find((item) => item.id === quoteId);
  if (!quote?.evidencePath || !quote.evidenceMime) throw new Error("截图证据不存在");
  return { ownerId: owner.id, evidencePath: quote.evidencePath, evidenceMime: quote.evidenceMime };
}

export async function createBookingPlan(input: unknown) {
  const owner = await requireOwner(); const value = bookingPlanInputSchema.parse(input); const key = value.idempotencyKey ?? crypto.randomUUID();
  return getDatabase().transaction(async (tx) => {
    await ownerLock(tx, owner.id);
    const existing = (await tx.select().from(bookingPlans).where(and(eq(bookingPlans.ownerId, owner.id), eq(bookingPlans.idempotencyKey, key))).limit(1))[0];
    if (existing) return { plan: existing, idempotent: true };
    const plan = (await tx.insert(bookingPlans).values(planValues(owner.id, value, key)).returning())[0];
    await audit(tx, owner.id, "create", "booking_plan", plan.id, ["hotelName", "checkIn", "checkOut", "status"]);
    return { plan, idempotent: false };
  });
}

export async function updateBookingPlan(id: string, input: unknown) {
  const owner = await requireOwner(); const value = bookingPlanPatchSchema.parse(input);
  return getDatabase().transaction(async (tx) => {
    await ownerLock(tx, owner.id);
    const current = (await tx.select().from(bookingPlans).where(and(eq(bookingPlans.id, id), eq(bookingPlans.ownerId, owner.id))).limit(1))[0];
    if (!current) throw new Error("酒店方案不存在");
    if (value.bookedQuoteId) {
      const quote = (await tx.select({ id: bookingQuotes.id }).from(bookingQuotes).where(and(eq(bookingQuotes.id, value.bookedQuoteId), eq(bookingQuotes.bookingPlanId, id), eq(bookingQuotes.ownerId, owner.id))).limit(1))[0];
      if (!quote) throw new Error("预订报价不存在或不属于当前方案");
    }
    const set: Record<string, unknown> = { updatedAt: new Date() };
    for (const key of ["hotelName", "city", "roomType", "guests", "breakfast", "cancellationPolicy", "currency", "status", "notes", "bookedQuoteId", "actualBookedCurrency"] as const) if (value[key] !== undefined) set[key] = value[key];
    for (const key of ["checkIn", "checkOut", "plannedBookAt", "nextCheckAt", "bookedAt"] as const) if (value[key] !== undefined) set[key] = d(value[key]);
    if (value.targetPrice !== undefined) set.targetPriceMinor = minor(value.targetPrice);
    if (value.actualBookedPrice !== undefined) set.actualBookedMinor = minor(value.actualBookedPrice);
    if (value.status === "booked" && value.bookedAt === undefined && !current.bookedAt) set.bookedAt = new Date();
    const row = (await tx.update(bookingPlans).set(set).where(and(eq(bookingPlans.id, id), eq(bookingPlans.ownerId, owner.id))).returning())[0];
    await audit(tx, owner.id, "update", "booking_plan", id, Object.keys(set).filter((key) => key !== "updatedAt"));
    return row;
  });
}

export async function deleteBookingPlan(id: string) {
  const owner = await requireOwner();
  const result = await getDatabase().transaction(async (tx) => {
    await ownerLock(tx, owner.id);
    const evidence = await tx.select({ evidencePath: bookingQuotes.evidencePath }).from(bookingQuotes).where(and(eq(bookingQuotes.bookingPlanId, id), eq(bookingQuotes.ownerId, owner.id)));
    await tx.delete(bookingQuotes).where(and(eq(bookingQuotes.bookingPlanId, id), eq(bookingQuotes.ownerId, owner.id)));
    const row = (await tx.delete(bookingPlans).where(and(eq(bookingPlans.id, id), eq(bookingPlans.ownerId, owner.id))).returning({ id: bookingPlans.id }))[0];
    if (!row) throw new Error("酒店方案不存在");
    await audit(tx, owner.id, "delete", "booking_plan", id, []);
    return { row, evidence: evidence.map((item) => item.evidencePath) };
  });
  await removeEvidence(owner.id, result.evidence); return result.row;
}

export async function addBookingQuote(planId: string, input: unknown) {
  const owner = await requireOwner(); const value = bookingQuoteInputSchema.parse(input); const key = value.idempotencyKey ?? crypto.randomUUID();
  return getDatabase().transaction(async (tx) => {
    await ownerLock(tx, owner.id);
    const plan = (await tx.select().from(bookingPlans).where(and(eq(bookingPlans.id, planId), eq(bookingPlans.ownerId, owner.id))).limit(1))[0];
    if (!plan) throw new Error("酒店方案不存在");
    const evidencePath = value.evidencePath ? evidenceAbsolute(owner.id, value.evidencePath) : null;
    if (evidencePath) {
      const metadata = await lstat(evidencePath);
      if (metadata.size !== value.evidenceSize) throw new Error("截图文件大小与报价元数据不一致");
      const usage = (await tx.select({ files: count(), bytes: sql<string>`coalesce(sum(${bookingQuotes.evidenceSize}), 0)` }).from(bookingQuotes).where(and(eq(bookingQuotes.ownerId, owner.id), isNotNull(bookingQuotes.evidencePath))))[0];
      if (Number(usage.files) >= MAX_EVIDENCE_FILES_PER_OWNER || Number(usage.bytes) + metadata.size > MAX_EVIDENCE_BYTES_PER_OWNER) throw new Error("私有截图存储配额已满，请清理旧报价证据");
    }
    const existing = (await tx.select().from(bookingQuotes).where(and(eq(bookingQuotes.ownerId, owner.id), eq(bookingQuotes.idempotencyKey, key))).limit(1))[0];
    if (existing) return { quote: existing, idempotent: true };
    const storedEvidencePath = evidencePath ? path.relative(process.cwd(), evidencePath).replaceAll("\\", "/") : null;
    const quote = (await tx.insert(bookingQuotes).values({ ownerId: owner.id, bookingPlanId: planId, channel: value.channel, currency: value.currency, originalPriceMinor: minor(value.originalPrice)!, taxesMinor: minor(value.taxes)!, feesMinor: minor(value.fees)!, discountMinor: minor(value.discount)!, pointsUsed: BigInt(value.pointsUsed), pointsEarned: value.pointsEarned == null ? null : BigInt(value.pointsEarned), pointValueMicros: value.pointValue == null ? null : (() => { const [whole, fraction = ""] = value.pointValue!.split("."); return BigInt(whole) * 1_000_000n + BigInt(fraction.padEnd(6, "0")); })(), quotedAt: new Date(value.quotedAt), sourceUrl: value.sourceUrl ?? null, evidencePath: storedEvidencePath, evidenceMime: value.evidenceMime ?? null, evidenceSize: value.evidenceSize ?? null, roomType: value.roomType, breakfast: value.breakfast, cancellationPolicy: value.cancellationPolicy, checkIn: new Date(value.checkIn), checkOut: new Date(value.checkOut), guests: value.guests, discountLabel: value.discountLabel ?? null, confirmedBenefits: value.confirmedBenefits, notes: value.notes ?? null, idempotencyKey: key }).returning())[0];
    await audit(tx, owner.id, "create", "booking_quote", quote.id, ["channel", "quotedAt", "originalPriceMinor", "pointsUsed", "pointsEarned"]);
    if (plan.targetPriceMinor !== null && quote.originalPriceMinor + quote.taxesMinor + quote.feesMinor - quote.discountMinor <= plan.targetPriceMinor) {
      await tx.insert(personalReminders).values({ ownerId: owner.id, sourceKey: `booking-target:${plan.id}:${quote.id}`, kind: "booking-target-price", title: `达到目标价格：${plan.hotelName}`, detail: `${quote.channel} 报价已低于或等于你设定的目标价格；请核对退改、早餐和积分条件。`, href: `/booking/${plan.id}`, deadlineAt: null, timeZone: "Asia/Hong_Kong" }).onConflictDoUpdate({ target: [personalReminders.ownerId, personalReminders.sourceKey], set: { active: true, status: "pending", updatedAt: new Date() } });
    }
    return { quote, idempotent: false };
  });
}

export async function deleteBookingQuote(planId: string, quoteId: string) {
  const owner = await requireOwner();
  const result = await getDatabase().transaction(async (tx) => {
    await ownerLock(tx, owner.id);
    const existing = (await tx.select({ id: bookingQuotes.id, evidencePath: bookingQuotes.evidencePath }).from(bookingQuotes).where(and(eq(bookingQuotes.id, quoteId), eq(bookingQuotes.bookingPlanId, planId), eq(bookingQuotes.ownerId, owner.id))).limit(1))[0];
    const row = (await tx.delete(bookingQuotes).where(and(eq(bookingQuotes.id, quoteId), eq(bookingQuotes.bookingPlanId, planId), eq(bookingQuotes.ownerId, owner.id))).returning({ id: bookingQuotes.id }))[0];
    if (!row) throw new Error("报价不存在");
    await audit(tx, owner.id, "delete", "booking_quote", quoteId, []);
    return { row, evidencePath: existing?.evidencePath ?? null };
  });
  await removeEvidence(owner.id, [result.evidencePath]); return result.row;
}
