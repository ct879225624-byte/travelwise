import "server-only";
import { and, desc, eq, ilike, max } from "drizzle-orm";
import { getDatabase } from "@/db/client";
import { auditLogs, evidence, guideCategories, guideEvidence, guideVersions, guides, programs, promotionEvidence, promotionVersions, promotions, ruleVersions, rules } from "@/db/schema";
import type { Database } from "@/db/client";
import { z } from "zod";

const dateOrNull = z.union([z.string().trim(), z.date(), z.null()]).optional().transform((value) => value instanceof Date ? value : value ? new Date(value) : null);
const list = z.union([z.string(), z.array(z.string())]).optional().transform((value) => Array.isArray(value) ? value : value ? value.split("\n").map((item) => item.trim()).filter(Boolean) : []);
const publicationValues = ["draft", "pending_review", "published", "withdrawn", "archived"] as const;
export const promotionInputSchema = z.object({
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/), title: z.string().min(1).max(200), summary: z.string().min(1).max(1000),
  category: z.string().min(1).max(80), platform: z.string().min(1).max(80).default("锦江荟"),
  eligibility: list, brands: list, channels: list, regions: list, steps: list, notes: list,
  rewardType: z.string().nullable().optional(), rewardAmount: z.union([z.string(), z.bigint(), z.null()]).optional().transform((value) => typeof value === "bigint" ? value : value ? BigInt(value) : null), rewardUnit: z.string().nullable().optional(),
  startsAt: dateOrNull, endsAt: dateOrNull, enrollmentStartsAt: dateOrNull, enrollmentEndsAt: dateOrNull,
  bookingStartsAt: dateOrNull, bookingEndsAt: dateOrNull, stayStartsAt: dateOrNull, stayEndsAt: dateOrNull,
  claimStartsAt: dateOrNull, claimEndsAt: dateOrNull, otherDeadlineAt: dateOrNull,
  timeZone: z.string().min(1).default("Asia/Shanghai"), qualification: z.enum(["unknown", "verified", "ineligible"]).default("unknown"),
  stacking: z.enum(["unknown", "allowed", "disallowed"]).default("unknown"), verificationStatus: z.enum(["official_verified", "community", "unverified", "conflict", "reverify"]).default("unverified"),
  isDemo: z.coerce.boolean().default(false), revisionReason: z.string().min(1).max(500).default("编辑内容"),
});
export type PromotionInput = z.input<typeof promotionInputSchema>;
function lifecycleFor(startsAt: Date | null, endsAt: Date | null): "scheduled" | "active" | "ended" | "unknown" { if (!startsAt || !endsAt) return "unknown"; const now = Date.now(); if (now < startsAt.getTime()) return "scheduled"; if (now >= endsAt.getTime()) return "ended"; return "active"; }

function splitLines(value: FormDataEntryValue | null) { return typeof value === "string" ? value.split("\n").map((item) => item.trim()).filter(Boolean) : []; }
export function promotionInputFromForm(form: FormData) {
  return promotionInputSchema.parse({
    slug: form.get("slug"), title: form.get("title"), summary: form.get("summary"), category: form.get("category"), platform: form.get("platform") || "锦江荟",
    eligibility: splitLines(form.get("eligibility")), brands: splitLines(form.get("brands")), channels: splitLines(form.get("channels")), regions: splitLines(form.get("regions")), steps: splitLines(form.get("steps")), notes: splitLines(form.get("notes")),
    rewardType: form.get("rewardType") || undefined, rewardAmount: form.get("rewardAmount") || undefined, rewardUnit: form.get("rewardUnit") || undefined,
    startsAt: form.get("startsAt") || undefined, endsAt: form.get("endsAt") || undefined, enrollmentStartsAt: form.get("enrollmentStartsAt") || undefined, enrollmentEndsAt: form.get("enrollmentEndsAt") || undefined,
    bookingStartsAt: form.get("bookingStartsAt") || undefined, bookingEndsAt: form.get("bookingEndsAt") || undefined, stayStartsAt: form.get("stayStartsAt") || undefined, stayEndsAt: form.get("stayEndsAt") || undefined,
    claimStartsAt: form.get("claimStartsAt") || undefined, claimEndsAt: form.get("claimEndsAt") || undefined, otherDeadlineAt: form.get("otherDeadlineAt") || undefined,
    timeZone: form.get("timeZone") || "Asia/Shanghai", qualification: form.get("qualification") || "unknown", stacking: form.get("stacking") || "unknown", verificationStatus: form.get("verificationStatus") || "unverified", isDemo: form.get("isDemo") === "true", revisionReason: form.get("revisionReason") || "编辑内容",
  });
}

async function programId() {
  const db = getDatabase();
  const existing = await db.select({ id: programs.id }).from(programs).where(eq(programs.code, "jinjiang-rewards"));
  if (existing[0]) return existing[0].id;
  const created = await db.insert(programs).values({ code: "jinjiang-rewards", name: "锦江荟", kind: "hotel", pointsName: "锦江积分" }).returning({ id: programs.id });
  return created[0].id;
}

async function audit(tx: Pick<Database, "insert">, actor: string, operation: string, entityType: string, entityId: string, changedFields: string[]) {
  await tx.insert(auditLogs).values({ actor, operation, entityType, entityId, changedFields });
}

export async function listAdminPromotions(search = "", status = "all") {
  const db = getDatabase();
  return db.select({ promotion: promotions, program: programs }).from(promotions).innerJoin(programs, eq(promotions.programId, programs.id))
    .where(and(search ? ilike(promotions.title, `%${search}%`) : undefined, status !== "all" ? eq(promotions.publicationStatus, status as "draft") : undefined)).orderBy(desc(promotions.updatedAt));
}

export async function getAdminPromotion(id: string) {
  const db = getDatabase();
  const rows = await db.select().from(promotions).where(eq(promotions.id, id));
  return rows[0] ?? null;
}

export async function listPromotionVersions(id: string) { return getDatabase().select().from(promotionVersions).where(eq(promotionVersions.promotionId, id)).orderBy(desc(promotionVersions.version)); }

export async function savePromotion(input: PromotionInput | z.output<typeof promotionInputSchema>, id: string | null, actor: string) {
  const data = promotionInputSchema.parse(input);
  const db = getDatabase();
  const pid = await programId();
  return db.transaction(async (tx) => {
    const values = {
      programId: pid, slug: data.slug, title: data.title, summary: data.summary, category: data.category, platform: data.platform,
      eligibility: data.eligibility, brands: data.brands, channels: data.channels, regions: data.regions, steps: data.steps, notes: data.notes,
      rewardType: data.rewardType ?? null, rewardAmount: data.rewardAmount ?? null, rewardUnit: data.rewardUnit ?? null, startsAt: data.startsAt, endsAt: data.endsAt,
      enrollmentStartsAt: data.enrollmentStartsAt, enrollmentEndsAt: data.enrollmentEndsAt, bookingStartsAt: data.bookingStartsAt, bookingEndsAt: data.bookingEndsAt,
      stayStartsAt: data.stayStartsAt, stayEndsAt: data.stayEndsAt, claimStartsAt: data.claimStartsAt, claimEndsAt: data.claimEndsAt, otherDeadlineAt: data.otherDeadlineAt,
      timeZone: data.timeZone, qualification: data.qualification, stacking: data.stacking, verificationStatus: data.verificationStatus, isDemo: data.isDemo, updatedAt: new Date(),
      lifecycleStatus: lifecycleFor(data.startsAt, data.endsAt),
    };
    let promotionId = id;
    if (id) {
      const current = await tx.select().from(promotions).where(eq(promotions.id, id));
      if (!current[0]) throw new Error("活动不存在");
      await tx.update(promotions).set(values).where(eq(promotions.id, id));
      const latest = await tx.select({ latest: max(promotionVersions.version) }).from(promotionVersions).where(eq(promotionVersions.promotionId, id));
      await tx.insert(promotionVersions).values({ promotionId: id, version: Number(latest[0]?.latest ?? 0) + 1, snapshot: values, revisionReason: data.revisionReason, actor });
      await audit(tx, actor, "promotion.update", "promotion", id, Object.keys(values));
    } else {
      const inserted = await tx.insert(promotions).values(values).returning({ id: promotions.id });
      promotionId = inserted[0].id;
      await tx.insert(promotionVersions).values({ promotionId, version: 1, snapshot: values, revisionReason: data.revisionReason, actor });
      await audit(tx, actor, "promotion.create", "promotion", promotionId, Object.keys(values));
    }
    return promotionId;
  });
}

export async function setPromotionStatus(id: string, status: "draft" | "pending_review" | "published" | "withdrawn" | "archived", actor: string) {
  if (!publicationValues.includes(status)) throw new Error("Invalid publication status");
  const db = getDatabase();
  await db.transaction(async (tx) => {
    if (status === "published") { const sources = await tx.select({ id: promotionEvidence.evidenceId }).from(promotionEvidence).where(eq(promotionEvidence.promotionId, id)); if (!sources.length) throw new Error("发布活动前必须关联来源证据"); }
    await tx.update(promotions).set({ publicationStatus: status, lifecycleStatus: status === "archived" ? "archived" : undefined, publishedAt: status === "published" ? new Date() : undefined, updatedAt: new Date() }).where(eq(promotions.id, id));
    await audit(tx, actor, `promotion.${status}`, "promotion", id, ["publicationStatus"]);
  });
}

export async function listRules() { return getDatabase().select({ rule: rules, version: ruleVersions }).from(rules).leftJoin(ruleVersions, eq(rules.id, ruleVersions.ruleId)).orderBy(desc(rules.updatedAt)); }
export async function listGuides(search = "", status = "all") { return getDatabase().select({ guide: guides, category: guideCategories }).from(guides).innerJoin(guideCategories, eq(guides.categoryId, guideCategories.id)).where(and(search ? ilike(guides.title, `%${search}%`) : undefined, status !== "all" ? eq(guides.publicationStatus, status as "draft") : undefined)).orderBy(desc(guides.updatedAt)); }
export async function getGuide(id: string) { const rows = await getDatabase().select({ guide: guides, category: guideCategories }).from(guides).innerJoin(guideCategories, eq(guides.categoryId, guideCategories.id)).where(eq(guides.id, id)); return rows[0] ?? null; }
export async function listGuideCategories() { return getDatabase().select().from(guideCategories).orderBy(guideCategories.position); }
export async function listEvidence() { return getDatabase().select().from(evidence).orderBy(desc(evidence.createdAt)); }
export async function listAuditLogs() { return getDatabase().select().from(auditLogs).orderBy(desc(auditLogs.occurredAt)).limit(100); }

export const guideInputSchema = z.object({ slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/), title: z.string().min(1).max(200), summary: z.string().min(1).max(1000), body: z.string().min(1), categoryId: z.uuid(), tags: list, verificationStatus: z.enum(["official_verified", "community", "unverified", "conflict", "reverify"]).default("unverified"), isDemo: z.coerce.boolean().default(false), revisionReason: z.string().min(1).default("编辑内容") });
export async function saveGuide(input: z.input<typeof guideInputSchema> | z.output<typeof guideInputSchema>, id: string | null, actor: string) {
  const data = guideInputSchema.parse(input); const pid = await programId(); const db = getDatabase();
  return db.transaction(async (tx) => {
    const values = { programId: pid, categoryId: data.categoryId, slug: data.slug, title: data.title, summary: data.summary, body: data.body, tags: data.tags, verificationStatus: data.verificationStatus, isDemo: data.isDemo, updatedAt: new Date() };
    let guideId = id;
    if (id) { const current = await tx.select().from(guides).where(eq(guides.id, id)); if (!current[0]) throw new Error("攻略不存在"); await tx.update(guides).set(values).where(eq(guides.id, id)); const latest = await tx.select({ latest: max(guideVersions.version) }).from(guideVersions).where(eq(guideVersions.guideId, id)); await tx.insert(guideVersions).values({ guideId: id, version: Number(latest[0]?.latest ?? 0) + 1, snapshot: values, revisionReason: data.revisionReason, actor }); await audit(tx, actor, "guide.update", "guide", id, Object.keys(values)); }
    else { const inserted = await tx.insert(guides).values(values).returning({ id: guides.id }); guideId = inserted[0].id; await tx.insert(guideVersions).values({ guideId, version: 1, snapshot: values, revisionReason: data.revisionReason, actor }); await audit(tx, actor, "guide.create", "guide", guideId, Object.keys(values)); }
    return guideId;
  });
}
export async function setGuideStatus(id: string, status: "draft" | "pending_review" | "published" | "withdrawn" | "archived", actor: string) { if (!publicationValues.includes(status)) throw new Error("Invalid publication status"); const db = getDatabase(); await db.transaction(async (tx) => { await tx.update(guides).set({ publicationStatus: status, publishedAt: status === "published" ? new Date() : undefined, updatedAt: new Date() }).where(eq(guides.id, id)); await audit(tx, actor, `guide.${status}`, "guide", id, ["publicationStatus"]); }); }

export async function saveEvidence(input: { sourceLabel: string; sourceUrl: string | null; sourceKind: "official" | "community" | "other"; excerpt: string; scope?: string; verificationStatus: "official_verified" | "community" | "unverified" | "conflict" | "reverify"; promotionId?: string; guideId?: string; ruleVersionId?: string; actor: string }) {
  const db = getDatabase(); return db.transaction(async (tx) => { const inserted = await tx.insert(evidence).values({ sourceLabel: input.sourceLabel, sourceUrl: input.sourceUrl, sourceKind: input.sourceKind, excerpt: input.excerpt, scope: input.scope ?? null, verificationStatus: input.verificationStatus, capturedAt: new Date() }).returning({ id: evidence.id }); const evidenceId = inserted[0].id; if (input.promotionId) await tx.insert(promotionEvidence).values({ promotionId: input.promotionId, evidenceId }); if (input.guideId) await tx.insert(guideEvidence).values({ guideId: input.guideId, evidenceId }); if (input.ruleVersionId) await tx.update(evidence).set({ ruleVersionId: input.ruleVersionId }).where(eq(evidence.id, evidenceId)); await audit(tx, input.actor, "evidence.create", "evidence", evidenceId, ["sourceLabel", "sourceUrl", "verificationStatus"]); return evidenceId; });
}

export const ruleInputSchema = z.object({ code: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/), name: z.string().min(1), type: z.string().min(1), terms: list, applicability: list, validFrom: z.coerce.date(), validUntil: dateOrNull, timeZone: z.string().min(1).default("Asia/Shanghai"), verificationStatus: z.enum(["official_verified", "community", "unverified", "conflict", "reverify"]).default("unverified"), revisionReason: z.string().min(1).default("首次录入"), ruleId: z.uuid().optional() });
export async function saveRule(input: z.input<typeof ruleInputSchema>, actor: string) {
  const data = ruleInputSchema.parse(input); const pid = await programId(); const db = getDatabase();
  return db.transaction(async (tx) => {
    let ruleId = data.ruleId;
    if (!ruleId) { const inserted = await tx.insert(rules).values({ programId: pid, code: data.code, name: data.name, type: data.type }).returning({ id: rules.id }); ruleId = inserted[0].id; await audit(tx, actor, "rule.create", "rule", ruleId, ["code", "name", "type"]); }
    const latest = await tx.select({ latest: max(ruleVersions.version) }).from(ruleVersions).where(eq(ruleVersions.ruleId, ruleId));
    const version = Number(latest[0]?.latest ?? 0) + 1;
    const inserted = await tx.insert(ruleVersions).values({ ruleId, programId: pid, version, terms: data.terms, applicability: data.applicability, validFrom: data.validFrom, validUntil: data.validUntil, timeZone: data.timeZone, verificationStatus: data.verificationStatus, revisionReason: data.revisionReason, structuredContent: {} }).returning({ id: ruleVersions.id });
    await tx.update(rules).set({ updatedAt: new Date() }).where(eq(rules.id, ruleId));
    await audit(tx, actor, "rule.version.create", "rule", ruleId, ["version", "terms", "applicability", "validFrom", "validUntil", "verificationStatus"]);
    return { ruleId, versionId: inserted[0].id, version };
  });
}
