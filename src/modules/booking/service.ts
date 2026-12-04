import "server-only";
import { and, asc, count, desc, eq, isNotNull, sql } from "drizzle-orm";
import { getDatabase, type Database } from "@/db/client";
import { auditLogs, bookingPlans, bookingQuoteImports, bookingQuotes, owners, personalReminders } from "@/db/schema";
import { PersonalForbiddenError, requireOwner, type Actor } from "@/modules/personal/auth";
import { assertGuestQuota } from "@/modules/guest/quota";
import { bookingPlanInputSchema, bookingPlanPatchSchema, bookingQuoteInputSchema } from "./types";
import { normalizeEvidencePath, readEvidenceFile, removeEvidenceFile, statEvidenceFile, withEvidenceBackupLock } from "./evidence-storage";
import { comparabilityKey, importReadiness, parseQuoteImport, quoteImportInputSchema, type ParsedQuote } from "./importer";

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
const MAX_EVIDENCE_FILES_PER_OWNER = 200;
const MAX_EVIDENCE_BYTES_PER_OWNER = 200 * 4 * 1024 * 1024;
function d(value?: string | null) { return value ? new Date(value) : null; }
// Guests can never hold evidence files (upload is not whitelisted and addBookingQuote refuses evidence for them),
// so their writes skip the site-wide backup lock and the extra connection it opens.
function evidenceLock<T>(owner: Actor, fn: () => Promise<T>) { return owner.kind === "guest" ? fn() : withEvidenceBackupLock(fn); }
function ownerLock(tx: Tx, ownerId: string) { return tx.select({ id: owners.id }).from(owners).where(eq(owners.id, ownerId)).for("update"); }
async function audit(tx: Tx, ownerId: string, operation: string, entityType: string, entityId: string, changedFields: string[]) { await tx.insert(auditLogs).values({ actorOwnerId: ownerId, operation, entityType, entityId, changedFields }); }
function planValues(ownerId: string, value: ReturnType<typeof bookingPlanInputSchema.parse>, idempotencyKey: string) {
  return { ownerId, hotelName: value.hotelName, city: value.city, checkIn: new Date(value.checkIn), checkOut: new Date(value.checkOut), roomType: value.roomType, guests: value.guests, breakfast: value.breakfast, cancellationPolicy: value.cancellationPolicy, currency: value.currency, status: value.status, targetPriceMinor: value.targetPrice == null ? null : minor(value.targetPrice), plannedBookAt: d(value.plannedBookAt), nextCheckAt: d(value.nextCheckAt), notes: value.notes ?? null, idempotencyKey };
}
function minor(value: string | null | undefined) { if (value == null) return null; const [whole, fraction = ""] = value.split("."); return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0")); }
async function removeEvidence(ownerId: string, storedPaths: Array<string | null>) {
  await Promise.all(storedPaths.filter((value): value is string => Boolean(value)).map(async (value) => { await removeEvidenceFile(ownerId, value); }));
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

export async function readBookingEvidence(ownerId: string, evidencePath: string) {
  normalizeEvidencePath(ownerId, evidencePath);
  return readEvidenceFile(ownerId, evidencePath);
}

export async function createBookingPlan(input: unknown) {
  const owner = await requireOwner(); const value = bookingPlanInputSchema.parse(input); const key = value.idempotencyKey ?? crypto.randomUUID();
  return getDatabase().transaction(async (tx) => {
    await ownerLock(tx, owner.id);
    const existing = (await tx.select().from(bookingPlans).where(and(eq(bookingPlans.ownerId, owner.id), eq(bookingPlans.idempotencyKey, key))).limit(1))[0];
    if (existing) return { plan: existing, idempotent: true };
    await assertGuestQuota(tx, owner, "bookingPlans");
    const plan = (await tx.insert(bookingPlans).values(planValues(owner.id, value, key)).returning())[0];
    await audit(tx, owner.id, "create", "booking_plan", plan.id, ["hotelName", "checkIn", "checkOut", "status"]);
    return { plan, idempotent: false };
  });
}

export async function updateBookingPlan(id: string, input: unknown) {
  const owner = await requireOwner(); const value = bookingPlanPatchSchema.parse(input);
  return evidenceLock(owner, () => getDatabase().transaction(async (tx) => {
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
  }));
}

export async function deleteBookingPlan(id: string) {
  const owner = await requireOwner();
  return evidenceLock(owner, async () => {
    const result = await getDatabase().transaction(async (tx) => {
      await ownerLock(tx, owner.id);
      const evidence = await tx.select({ evidencePath: bookingQuotes.evidencePath }).from(bookingQuotes).where(and(eq(bookingQuotes.bookingPlanId, id), eq(bookingQuotes.ownerId, owner.id)));
      await tx.delete(bookingQuotes).where(and(eq(bookingQuotes.bookingPlanId, id), eq(bookingQuotes.ownerId, owner.id)));
      await tx.delete(bookingQuoteImports).where(and(eq(bookingQuoteImports.bookingPlanId, id), eq(bookingQuoteImports.ownerId, owner.id)));
      const row = (await tx.delete(bookingPlans).where(and(eq(bookingPlans.id, id), eq(bookingPlans.ownerId, owner.id))).returning({ id: bookingPlans.id }))[0];
      if (!row) throw new Error("酒店方案不存在");
      await audit(tx, owner.id, "delete", "booking_plan", id, []);
      return { row, evidence: evidence.map((item) => item.evidencePath) };
    });
    await removeEvidence(owner.id, result.evidence);
    return result.row;
  });
}

export async function addBookingQuote(planId: string, input: unknown) {
  const owner = await requireOwner(); const value = bookingQuoteInputSchema.parse(input);
  if (owner.kind === "guest" && value.evidencePath) throw new PersonalForbiddenError("试用版未开放此功能，可看案例页了解");
  const key = value.idempotencyKey ?? crypto.randomUUID();
  return evidenceLock(owner, () => getDatabase().transaction(async (tx) => {
    await ownerLock(tx, owner.id);
    const plan = (await tx.select().from(bookingPlans).where(and(eq(bookingPlans.id, planId), eq(bookingPlans.ownerId, owner.id))).limit(1))[0];
    if (!plan) throw new Error("酒店方案不存在");
    const evidencePath = value.evidencePath ? normalizeEvidencePath(owner.id, value.evidencePath) : null;
    if (evidencePath) {
      const metadata = await statEvidenceFile(owner.id, evidencePath.logicalPath);
      if (metadata.size !== value.evidenceSize) throw new Error("截图文件大小与报价元数据不一致");
      const usage = (await tx.select({ files: count(), bytes: sql<string>`coalesce(sum(${bookingQuotes.evidenceSize}), 0)` }).from(bookingQuotes).where(and(eq(bookingQuotes.ownerId, owner.id), isNotNull(bookingQuotes.evidencePath))))[0];
      if (Number(usage.files) >= MAX_EVIDENCE_FILES_PER_OWNER || Number(usage.bytes) + metadata.size > MAX_EVIDENCE_BYTES_PER_OWNER) throw new Error("私有截图存储配额已满，请清理旧报价证据");
    }
    const existing = (await tx.select().from(bookingQuotes).where(and(eq(bookingQuotes.ownerId, owner.id), eq(bookingQuotes.idempotencyKey, key))).limit(1))[0];
    if (existing) return { quote: existing, idempotent: true };
    // After the idempotency lookup, so retrying a quote that was already saved at the limit returns it instead of a quota error.
    await assertGuestQuota(tx, owner, "quotesPerPlan", { planId });
    const storedEvidencePath = evidencePath?.logicalPath ?? null;
    if (value.importId) {
      const imported = (await tx.select({ id: bookingQuoteImports.id, ownerId: bookingQuoteImports.ownerId, status: bookingQuoteImports.status }).from(bookingQuoteImports).where(and(eq(bookingQuoteImports.id, value.importId), eq(bookingQuoteImports.ownerId, owner.id))).limit(1))[0];
      if (!imported || imported.status !== "draft") throw new Error("报价导入草稿不存在或已处理");
    }
    const day = (value: Date | string) => new Date(value).toLocaleDateString("en-CA", { timeZone: "Asia/Shanghai" });
    if (value.comparabilityStatus === "strict" && (day(value.checkIn) !== day(plan.checkIn) || day(value.checkOut) !== day(plan.checkOut) || value.guests !== plan.guests || value.currency !== plan.currency)) throw new Error("严格可比报价的住宿条件与当前方案不一致");
    const quote = (await tx.insert(bookingQuotes).values({ ownerId: owner.id, bookingPlanId: planId, importId: value.importId ?? null, channel: value.channel, currency: value.currency, originalPriceMinor: minor(value.originalPrice)!, taxesMinor: minor(value.taxes)!, feesMinor: minor(value.fees)!, discountMinor: minor(value.discount)!, pointsUsed: BigInt(value.pointsUsed), pointsEarned: value.pointsEarned == null ? null : BigInt(value.pointsEarned), pointValueMicros: value.pointValue == null ? null : (() => { const [whole, fraction = ""] = value.pointValue!.split("."); return BigInt(whole) * 1_000_000n + BigInt(fraction.padEnd(6, "0")); })(), quotedAt: new Date(value.quotedAt), sourceUrl: value.sourceUrl ?? null, evidencePath: storedEvidencePath, evidenceMime: value.evidenceMime ?? null, evidenceSize: value.evidenceSize ?? null, roomType: value.roomType, breakfast: value.breakfast, cancellationPolicy: value.cancellationPolicy, checkIn: new Date(value.checkIn), checkOut: new Date(value.checkOut), guests: value.guests, hotelKey: value.hotelKey ?? null, bedType: value.bedType ?? null, taxesIncluded: value.taxesIncluded ?? null, feesIncluded: value.feesIncluded ?? null, paymentType: value.paymentType, accessScope: value.accessScope, comparabilityKey: value.comparabilityKey ?? null, comparabilityStatus: value.comparabilityStatus, discountLabel: value.discountLabel ?? null, confirmedBenefits: value.confirmedBenefits, notes: value.notes ?? null, idempotencyKey: key }).returning())[0];
    await audit(tx, owner.id, "create", "booking_quote", quote.id, ["channel", "quotedAt", "originalPriceMinor", "pointsUsed", "pointsEarned"]);
    if ((value.comparabilityStatus === "legacy" || value.comparabilityStatus === "strict") && plan.targetPriceMinor !== null && quote.currency === plan.currency && quote.originalPriceMinor + quote.taxesMinor + quote.feesMinor - quote.discountMinor <= plan.targetPriceMinor) {
      await tx.insert(personalReminders).values({ ownerId: owner.id, sourceKey: `booking-target:${plan.id}:${quote.id}`, kind: "booking-target-price", title: `达到目标价格：${plan.hotelName}`, detail: `${quote.channel} 报价已低于或等于你设定的目标价格；请核对退改、早餐和积分条件。`, href: `/booking/${plan.id}`, deadlineAt: null, timeZone: "Asia/Hong_Kong" }).onConflictDoUpdate({ target: [personalReminders.ownerId, personalReminders.sourceKey], set: { active: true, status: "pending", updatedAt: new Date() } });
    }
    return { quote, idempotent: false };
  }));
}

export async function createQuoteImport(input: unknown) {
  const owner = await requireOwner(); const value = quoteImportInputSchema.parse(input); const parsed = parseQuoteImport(value);
  const rows = parsed.map((item) => ({ ...item, sourceUrl: item.sourceUrl || value.sourceUrl || "" }));
  const row = await getDatabase().transaction(async (tx) => { await assertGuestQuota(tx, owner, "quoteImports"); return (await tx.insert(bookingQuoteImports).values({ ownerId: owner.id, inputType: value.inputType, rawText: value.content, sourceUrl: value.sourceUrl ?? null, parseVersion: "v1.3-b-1", parsedFields: { rows }, uncertainFields: [...new Set(rows.flatMap((item) => item.uncertainFields))], manualRevisions: [], status: "draft" }).returning())[0]; });
  return { import: row, rows };
}

export async function saveImportedQuote(planId: string, importId: string, input: { fields: ParsedQuote; confirmations: string[]; manualRevisions: string[]; evidencePath?: string | null; evidenceMime?: "image/png" | "image/jpeg" | "image/webp" | "image/gif" | null; evidenceSize?: number | null; pointValue?: string | null }) {
  const owner = await requireOwner();
  const imported = (await getDatabase().select().from(bookingQuoteImports).where(and(eq(bookingQuoteImports.id, importId), eq(bookingQuoteImports.ownerId, owner.id))).limit(1))[0];
  if (!imported || imported.status !== "draft") throw new Error("报价导入草稿不存在或已处理");
  const fields = input.fields; const status = importReadiness(fields, input.confirmations);
  if (status !== "strict") throw new Error("请先确认日期、总价、税费、取消规则和酒店身份，或保存为待核实报价");
  const quoteInput = { ...fields, originalPrice: fields.originalPrice, taxes: fields.taxes || "0", fees: fields.fees || "0", discount: fields.discount || "0", pointsUsed: fields.pointsUsed || "0", pointsEarned: fields.pointsEarned || null, pointValue: input.pointValue ?? null, quotedAt: fields.quotedAt, sourceUrl: fields.sourceUrl || imported.sourceUrl, checkIn: `${fields.checkIn}T00:00:00.000Z`, checkOut: `${fields.checkOut}T00:00:00.000Z`, guests: Number(fields.guests), importId, hotelKey: fields.hotelKey, bedType: fields.bedType || null, taxesIncluded: fields.taxesIncluded, feesIncluded: fields.feesIncluded, paymentType: fields.paymentType, accessScope: fields.accessScope, comparabilityStatus: status, comparabilityKey: comparabilityKey({ hotelKey: fields.hotelKey, checkIn: fields.checkIn, checkOut: fields.checkOut, guests: Number(fields.guests), roomType: fields.roomType, bedType: fields.bedType, breakfast: fields.breakfast, cancellationPolicy: fields.cancellationPolicy, currency: fields.currency, taxesIncluded: fields.taxesIncluded, feesIncluded: fields.feesIncluded, paymentType: fields.paymentType, accessScope: fields.accessScope, pointsUsed: fields.pointsUsed || "0", pointsEarned: fields.pointsEarned || null }), confirmedBenefits: [], idempotencyKey: crypto.randomUUID(), evidencePath: input.evidencePath ?? null, evidenceMime: input.evidenceMime ?? null, evidenceSize: input.evidenceSize ?? null, discountLabel: null, notes: "V1.3-B 快速导入；已人工确认字段：" + input.confirmations.join(", ") };
  const result = await addBookingQuote(planId, quoteInput);
  const savedCount = await getDatabase().select({ count: count() }).from(bookingQuotes).where(and(eq(bookingQuotes.importId, importId), eq(bookingQuotes.ownerId, owner.id)));
  const expectedCount = Array.isArray(imported.parsedFields?.rows) ? imported.parsedFields.rows.length : 1;
  await getDatabase().update(bookingQuoteImports).set({ bookingPlanId: planId, manualRevisions: input.manualRevisions, status: Number(savedCount[0]?.count ?? 0) >= expectedCount ? "saved" : "draft", reviewedAt: Number(savedCount[0]?.count ?? 0) >= expectedCount ? new Date() : null, updatedAt: new Date() }).where(and(eq(bookingQuoteImports.id, importId), eq(bookingQuoteImports.ownerId, owner.id)));
  return result;
}

export async function deleteQuoteImport(importId: string) {
  const owner = await requireOwner(); const row = (await getDatabase().delete(bookingQuoteImports).where(and(eq(bookingQuoteImports.id, importId), eq(bookingQuoteImports.ownerId, owner.id), eq(bookingQuoteImports.status, "draft"))).returning({ id: bookingQuoteImports.id }))[0]; if (!row) throw new Error("只能删除尚未保存的导入草稿"); return row;
}

export async function deleteBookingQuote(planId: string, quoteId: string) {
  const owner = await requireOwner();
  return evidenceLock(owner, async () => {
    const result = await getDatabase().transaction(async (tx) => {
      await ownerLock(tx, owner.id);
      const existing = (await tx.select({ id: bookingQuotes.id, evidencePath: bookingQuotes.evidencePath }).from(bookingQuotes).where(and(eq(bookingQuotes.id, quoteId), eq(bookingQuotes.bookingPlanId, planId), eq(bookingQuotes.ownerId, owner.id))).limit(1))[0];
      const row = (await tx.delete(bookingQuotes).where(and(eq(bookingQuotes.id, quoteId), eq(bookingQuotes.bookingPlanId, planId), eq(bookingQuotes.ownerId, owner.id))).returning({ id: bookingQuotes.id }))[0];
      if (!row) throw new Error("报价不存在");
      await audit(tx, owner.id, "delete", "booking_quote", quoteId, []);
      return { row, evidencePath: existing?.evidencePath ?? null };
    });
    await removeEvidence(owner.id, [result.evidencePath]);
    return result.row;
  });
}
