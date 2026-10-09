import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { evidence, programs, promotions, ruleVersions } from "@/db/schema";
import type { Database } from "@/db/client";
import { publicPromotionSchema, slugSchema } from "./model";

// This query returns public DTOs only, never rows from personal/admin tables.
export async function queryPublishedPromotions(db: Database, options: { slug?: string; includeDemo: boolean }) {
  const rows = await db.select({ promotion: promotions, program: programs, ruleVersion: ruleVersions })
    .from(promotions).innerJoin(programs, eq(promotions.programId, programs.id))
    .innerJoin(ruleVersions, eq(promotions.ruleVersionId, ruleVersions.id))
    .where(and(eq(promotions.publicationStatus, "published"),
      options.includeDemo ? undefined : eq(promotions.isDemo, false),
      options.slug === undefined ? undefined : eq(promotions.slug, slugSchema.parse(options.slug))))
    .orderBy(desc(promotions.createdAt));
  if (!rows.length) return [];
  const sources = await db.select().from(evidence).where(inArray(evidence.ruleVersionId, rows.map((row) => row.ruleVersion.id)));
  return rows.map(({ promotion, program, ruleVersion }) => publicPromotionSchema.parse({
    id: promotion.id, slug: promotion.slug, title: promotion.title, summary: promotion.summary, category: promotion.category,
    programId: program.id, programName: program.name, pointsName: program.pointsName,
    isDemo: promotion.isDemo, isSuspended: promotion.isSuspended, startsAt: promotion.startsAt.toISOString(), endsAt: promotion.endsAt.toISOString(),
    timeZone: promotion.timeZone, qualification: promotion.qualification, stacking: promotion.stacking,
    ruleVersion: { id: ruleVersion.id, version: ruleVersion.version, terms: ruleVersion.terms, isDemo: ruleVersion.isDemo },
    evidence: sources.filter((source) => source.ruleVersionId === ruleVersion.id).map((source) => ({
      id: source.id, sourceLabel: source.sourceLabel, sourceUrl: source.sourceUrl, excerpt: source.excerpt, isDemo: source.isDemo,
      capturedAt: source.capturedAt.toISOString(), verifiedAt: source.verifiedAt?.toISOString() ?? null,
    })),
  }));
}
