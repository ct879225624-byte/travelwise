import "server-only";
import { and, desc, eq, ilike, inArray } from "drizzle-orm";
import { evidence, programs, promotionEvidence, promotions, ruleVersions } from "@/db/schema";
import type { Database } from "@/db/client";
import { publicPromotionSchema, slugSchema } from "./model";

// This query returns public DTOs only, never rows from personal/admin tables.
export async function queryPublishedPromotions(db: Database, options: { slug?: string; includeDemo: boolean; search?: string; category?: string }) {
  const rows = await db.select({ promotion: promotions, program: programs, ruleVersion: ruleVersions })
    .from(promotions).innerJoin(programs, eq(promotions.programId, programs.id))
    .leftJoin(ruleVersions, eq(promotions.ruleVersionId, ruleVersions.id))
    .where(and(eq(promotions.publicationStatus, "published"),
      options.includeDemo ? undefined : eq(promotions.isDemo, false),
      options.search ? ilike(promotions.title, `%${options.search}%`) : undefined,
      options.category ? eq(promotions.category, options.category) : undefined,
      options.slug === undefined ? undefined : eq(promotions.slug, slugSchema.parse(options.slug))))
    .orderBy(desc(promotions.isDemo), desc(promotions.createdAt));
  if (!rows.length) return [];
  const ruleIds = rows.flatMap((row) => row.ruleVersion?.id ? [row.ruleVersion.id] : []);
  const promotionIds = rows.map((row) => row.promotion.id);
  const linked = promotionIds.length ? await db.select({ promotionId: promotionEvidence.promotionId, evidence: evidence }).from(promotionEvidence).innerJoin(evidence, eq(promotionEvidence.evidenceId, evidence.id)).where(inArray(promotionEvidence.promotionId, promotionIds)) : [];
  const sources = ruleIds.length ? await db.select().from(evidence).where(inArray(evidence.ruleVersionId, ruleIds)) : [];
  return rows.map(({ promotion, program, ruleVersion }) => publicPromotionSchema.parse({
    id: promotion.id, slug: promotion.slug, title: promotion.title, summary: promotion.summary, category: promotion.category,
    programId: program.id, programName: program.name, pointsName: program.pointsName,
    platform: promotion.platform, isDemo: promotion.isDemo, isSuspended: promotion.isSuspended, startsAt: promotion.startsAt?.toISOString() ?? null, endsAt: promotion.endsAt?.toISOString() ?? null,
    lifecycleStatus: promotion.lifecycleStatus, verificationStatus: promotion.verificationStatus, eligibility: promotion.eligibility, rewardType: promotion.rewardType, rewardAmount: promotion.rewardAmount?.toString() ?? null, rewardUnit: promotion.rewardUnit,
    dates: { enrollmentStartsAt: promotion.enrollmentStartsAt?.toISOString() ?? null, enrollmentEndsAt: promotion.enrollmentEndsAt?.toISOString() ?? null, bookingStartsAt: promotion.bookingStartsAt?.toISOString() ?? null, bookingEndsAt: promotion.bookingEndsAt?.toISOString() ?? null, stayStartsAt: promotion.stayStartsAt?.toISOString() ?? null, stayEndsAt: promotion.stayEndsAt?.toISOString() ?? null, claimStartsAt: promotion.claimStartsAt?.toISOString() ?? null, claimEndsAt: promotion.claimEndsAt?.toISOString() ?? null, otherDeadlineAt: promotion.otherDeadlineAt?.toISOString() ?? null },
    brands: promotion.brands, channels: promotion.channels, regions: promotion.regions, steps: promotion.steps, notes: promotion.notes,
    timeZone: promotion.timeZone, qualification: promotion.qualification, stacking: promotion.stacking,
    ruleVersion: ruleVersion ? { id: ruleVersion.id, version: ruleVersion.version, terms: ruleVersion.terms, isDemo: ruleVersion.isDemo } : { id: "00000000-0000-4000-8000-000000000000", version: 1, terms: ["当前活动尚未关联规则版本。"], isDemo: promotion.isDemo },
    evidence: [...sources.filter((source) => source.ruleVersionId === ruleVersion?.id).map((source) => ({
      id: source.id, sourceLabel: source.sourceLabel, sourceUrl: source.sourceUrl, excerpt: source.excerpt, sourceKind: source.sourceKind, originalPublishedAt: source.originalPublishedAt?.toISOString() ?? null, isDemo: source.isDemo,
      capturedAt: source.capturedAt.toISOString(), verifiedAt: source.verifiedAt?.toISOString() ?? null, verificationStatus: source.verificationStatus,
    })), ...linked.filter((item) => item.promotionId === promotion.id).map(({ evidence: source }) => ({
      id: source.id, sourceLabel: source.sourceLabel, sourceUrl: source.sourceUrl, excerpt: source.excerpt, sourceKind: source.sourceKind, originalPublishedAt: source.originalPublishedAt?.toISOString() ?? null, isDemo: source.isDemo,
      capturedAt: source.capturedAt.toISOString(), verifiedAt: source.verifiedAt?.toISOString() ?? null, verificationStatus: source.verificationStatus,
    }))].filter((source, index, list) => list.findIndex((candidate) => candidate.id === source.id) === index).map((source) => ({
      ...source,
    })),
  }));
}
