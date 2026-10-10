import "server-only";
import { and, desc, eq, ilike } from "drizzle-orm";
import { getDatabase } from "@/db/client";
import { evidence, guideCategories, guideEvidence, guidePromotions, guideRuleVersions, guides, programs, promotions, ruleVersions, rules } from "@/db/schema";
import { readEnvironment } from "@/shared/env";

export async function listPublishedGuides(search?: string, category?: string) {
  if (readEnvironment().source === "demo") return [];
  return getDatabase().select({ guide: guides, category: guideCategories, program: programs }).from(guides).innerJoin(guideCategories, eq(guides.categoryId, guideCategories.id)).innerJoin(programs, eq(guides.programId, programs.id)).where(and(eq(guides.publicationStatus, "published"), search ? ilike(guides.title, `%${search}%`) : undefined, category ? eq(guideCategories.slug, category) : undefined)).orderBy(desc(guides.publishedAt));
}

export async function getPublishedGuide(slug: string) {
  if (readEnvironment().source === "demo") return null;
  const db = getDatabase();
  const rows = await db.select({ guide: guides, category: guideCategories, program: programs }).from(guides).innerJoin(guideCategories, eq(guides.categoryId, guideCategories.id)).innerJoin(programs, eq(guides.programId, programs.id)).where(and(eq(guides.slug, slug), eq(guides.publicationStatus, "published")));
  if (!rows[0]) return null;
  const [linkedRules, linkedPromotions, linkedEvidence] = await Promise.all([
    db.select({ rule: rules, version: ruleVersions }).from(guideRuleVersions).innerJoin(ruleVersions, eq(guideRuleVersions.ruleVersionId, ruleVersions.id)).innerJoin(rules, eq(ruleVersions.ruleId, rules.id)).where(eq(guideRuleVersions.guideId, rows[0].guide.id)),
    db.select({ promotion: promotions }).from(guidePromotions).innerJoin(promotions, eq(guidePromotions.promotionId, promotions.id)).where(and(eq(guidePromotions.guideId, rows[0].guide.id), eq(promotions.publicationStatus, "published"))),
    db.select({ evidence }).from(guideEvidence).innerJoin(evidence, eq(guideEvidence.evidenceId, evidence.id)).where(eq(guideEvidence.guideId, rows[0].guide.id)),
  ]);
  return { ...rows[0], linkedRules, linkedPromotions, linkedEvidence };
}
