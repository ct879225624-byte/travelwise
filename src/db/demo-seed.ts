import { eq } from "drizzle-orm";
import type { Database } from "./client";
import { auditLogs, evidence, programs, promotions, rules, ruleVersions } from "./schema";
import { demoProgram, demoPromotions, demoRuleId } from "@/modules/intelligence/demo";

// Caller supplies a transaction, so fixture rows and audit entries commit together.
export async function insertDemo(db: Pick<Database, "insert" | "select">) {
  const existing = await db.select({ id: programs.id }).from(programs).where(eq(programs.code, demoProgram.code));
  const programId = existing[0]?.id ?? demoProgram.id;
  await db.insert(programs).values({ ...demoProgram, id: programId }).onConflictDoNothing();
  await db.insert(rules).values({ id: demoRuleId, programId, code: "demo-stay-points", name: "DEMO · 住宿积分示例规则" }).onConflictDoNothing();
  for (const demo of demoPromotions) {
    await db.insert(ruleVersions).values({ id: demo.ruleVersion.id, ruleId: demoRuleId, programId,
      version: demo.ruleVersion.version, terms: demo.ruleVersion.terms, isDemo: true,
      validFrom: new Date(demo.startsAt), validUntil: new Date(demo.endsAt), timeZone: demo.timeZone }).onConflictDoNothing();
    const inserted = await db.insert(promotions).values({ id: demo.id, programId, ruleVersionId: demo.ruleVersion.id,
      slug: demo.slug, title: demo.title, summary: demo.summary, category: demo.category, publicationStatus: "published",
      isDemo: true, startsAt: new Date(demo.startsAt), endsAt: new Date(demo.endsAt), timeZone: demo.timeZone }).onConflictDoNothing().returning({ id: promotions.id });
    for (const source of demo.evidence) {
      await db.insert(evidence).values({ ...source, ruleVersionId: demo.ruleVersion.id,
        capturedAt: new Date(source.capturedAt), verifiedAt: null }).onConflictDoNothing();
    }
    if (inserted.length) await db.insert(auditLogs).values({ operation: "development.demo_seed", entityType: "promotion",
      entityId: demo.id, changedFields: ["demo_fixture"] });
  }
}
