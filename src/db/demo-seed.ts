import { eq } from "drizzle-orm";
import type { Database } from "./client";
import { auditLogs, evidence, guideCategories, guideEvidence, guideRuleVersions, guideVersions, guides, promotionEvidence, programs, promotions, promotionVersions, rules, ruleVersions } from "./schema";
import { demoProgram, demoPromotions, demoRuleId } from "@/modules/intelligence/demo";

// Caller supplies a transaction, so fixture rows and audit entries commit together.
export async function insertDemo(db: Pick<Database, "insert" | "select">) {
  const existing = await db.select({ id: programs.id }).from(programs).where(eq(programs.code, demoProgram.code));
  const programId = existing[0]?.id ?? demoProgram.id;
  await db.insert(programs).values({ ...demoProgram, id: programId }).onConflictDoNothing();
  await db.insert(rules).values({ id: demoRuleId, programId, code: "demo-stay-points", name: "DEMO · 住宿积分示例规则" }).onConflictDoNothing();
  for (const demo of demoPromotions) {
    const ruleVersion = demo.ruleVersion;
    if (!ruleVersion) continue;
    await db.insert(ruleVersions).values({ id: ruleVersion.id, ruleId: demoRuleId, programId,
      version: ruleVersion.version, terms: ruleVersion.terms, isDemo: true,
      validFrom: new Date(demo.startsAt!), validUntil: new Date(demo.endsAt!), timeZone: demo.timeZone }).onConflictDoNothing();
    const inserted = await db.insert(promotions).values({ id: demo.id, programId, ruleVersionId: ruleVersion.id,
      slug: demo.slug, title: demo.title, summary: demo.summary, category: demo.category, publicationStatus: "published",
      isDemo: true, startsAt: new Date(demo.startsAt!), endsAt: new Date(demo.endsAt!), timeZone: demo.timeZone }).onConflictDoNothing().returning({ id: promotions.id });
    for (const source of demo.evidence) {
      await db.insert(evidence).values({ id: source.id, ruleVersionId: ruleVersion.id, sourceLabel: source.sourceLabel, sourceUrl: source.sourceUrl, excerpt: source.excerpt, sourceKind: source.sourceKind, originalPublishedAt: source.originalPublishedAt ? new Date(source.originalPublishedAt) : null, isDemo: source.isDemo, capturedAt: new Date(source.capturedAt), verifiedAt: null, verificationStatus: source.verificationStatus }).onConflictDoNothing();
    }
    if (inserted.length) await db.insert(auditLogs).values({ operation: "development.demo_seed", entityType: "promotion",
      entityId: demo.id, changedFields: ["demo_fixture"] });
  }

  const categoryNames = ["会员等级与权益", "会员升级和保级", "基础积分获取", "多倍积分房价", "积分抵房费", "积分商城及其他兑换", "会员折上折", "优惠券与折扣叠加", "周期性和限时活动", "联名信用卡", "积分有效期", "飞客社区玩法与避坑"];
  const categories: string[] = [];
  for (const [index, name] of categoryNames.entries()) {
    const slug = `jinjiang-guide-${index + 1}`;
    const found = await db.select({ id: guideCategories.id }).from(guideCategories).where(eq(guideCategories.slug, slug));
    const categoryId = found[0]?.id ?? crypto.randomUUID();
    categories.push(categoryId);
    await db.insert(guideCategories).values({ id: categoryId, slug, name, position: index + 1 }).onConflictDoNothing();
  }

  const realRuleId = "20000000-0000-4000-8000-000000000002";
  const realVersionId = "40000000-0000-4000-8000-000000000002";
  const realPromotionId = "30000000-0000-4000-8000-000000000002";
  const realEvidenceId = "50000000-0000-4000-8000-000000000002";
  await db.insert(rules).values({ id: realRuleId, programId, code: "spdb-jinjiang-2026", name: "浦发锦江联名卡 2026 住宿达标礼", type: "co-branded-card" }).onConflictDoNothing();
  await db.insert(ruleVersions).values({ id: realVersionId, ruleId: realRuleId, programId, version: 1, terms: ["2026 年 1 月 1 日至 12 月 31 日，通过锦江荟官方平台预订并在线支付，持卡人本人累计入住每满 15 间夜可获 10000 锦江积分。", "每个自然年最多获赠 5 次；达标后 5 个工作日内发放积分礼包，礼包自收到之日起 60 天内领取。"], applicability: ["浦发银行锦江 WeHotel 联名信用卡主卡持卡人", "本人入住，官方平台预订并在线支付"], validFrom: new Date("2026-01-01T00:00:00+08:00"), validUntil: new Date("2026-12-31T23:59:59+08:00"), timeZone: "Asia/Shanghai", verificationStatus: "official_verified", publicationStatus: "published", publishedAt: new Date("2026-01-01T00:00:00+08:00"), revisionReason: "首批官方资料核实" }).onConflictDoNothing();
  await db.insert(promotions).values({ id: realPromotionId, programId, ruleVersionId: realVersionId, slug: "spdb-jinjiang-2026-stay-reward", title: "浦发锦江WeHotel联名卡住宿达标礼", summary: "2026 年活动期内，符合条件的主卡持卡人通过锦江荟官方平台预订并在线支付，累计入住每满 15 间夜可获 10000 锦江积分。", category: "联名信用卡", platform: "浦发银行 / 锦江荟", publicationStatus: "published", lifecycleStatus: "active", verificationStatus: "official_verified", eligibility: ["浦发银行锦江 WeHotel 联名信用卡主卡持卡人", "本人入住且通过锦江荟官方平台预订并在线支付"], rewardType: "锦江积分", rewardAmount: 10000n, rewardUnit: "积分/15间夜", startsAt: new Date("2026-01-01T00:00:00+08:00"), endsAt: new Date("2026-12-31T23:59:59+08:00"), stayStartsAt: new Date("2026-01-01T00:00:00+08:00"), stayEndsAt: new Date("2026-12-31T23:59:59+08:00"), claimEndsAt: new Date("2027-03-01T23:59:59+08:00"), timeZone: "Asia/Shanghai", brands: [], channels: ["锦江荟 App", "锦江荟公众号", "锦江 WeHotel 官网", "客服热线"], regions: ["中国大陆"], steps: ["使用符合条件的主卡", "通过官方平台预订并在线支付", "本人入住并累计间夜", "达标后在礼包有效期内领取积分"], notes: ["每个自然年最多 5 次", "积分礼包达标后 5 个工作日内发放", "具体细则以官方活动页面为准"], qualification: "verified", stacking: "unknown", publishedAt: new Date("2026-01-01T00:00:00+08:00") }).onConflictDoNothing();
  await db.insert(promotionVersions).values({ promotionId: realPromotionId, version: 1, snapshot: { title: "浦发锦江WeHotel联名卡住宿达标礼", startsAt: "2026-01-01T00:00:00+08:00", endsAt: "2026-12-31T23:59:59+08:00" }, revisionReason: "首批官方资料核实", actor: "seed" }).onConflictDoNothing();
  await db.insert(evidence).values({ id: realEvidenceId, ruleVersionId: realVersionId, sourceLabel: "浦发银行信用卡 · 浦发银行锦江WeHotel联名信用卡权益细则", sourceUrl: "https://www.spdbccc.com.cn/zh/wap/miniSite/1435/tk.html", sourceKind: "official", originalPublishedAt: new Date("2025-12-01T00:00:00+08:00"), capturedAt: new Date("2026-10-10T00:00:00+08:00"), verifiedAt: new Date("2026-10-10T00:00:00+08:00"), verificationStatus: "official_verified", excerpt: "活动期为 2026 年 1 月 1 日至 12 月 31 日；主卡持卡人通过锦江荟官方平台预订并在线支付，累计入住每满 15 间夜可获 10000 锦江积分，每自然年最多 5 次。", scope: "住宿达标礼" }).onConflictDoNothing();
  await db.insert(promotionEvidence).values({ promotionId: realPromotionId, evidenceId: realEvidenceId }).onConflictDoNothing();
  const guideId = "60000000-0000-4000-8000-000000000001";
  await db.insert(guides).values({ id: guideId, programId, categoryId: categories[2], slug: "jinjiang-points-earning-basics", title: "锦江荟基础积分获取：先确认实际支付金额", summary: "官方协议说明积分按实际支付金额和适用积分倍数计算，优惠抵扣部分不计入实际支付金额。", body: "锦江荟 App 服务协议写明：会员实际获得积分＝该笔订单的实际支付金额 × 订单适用板块及会员等级对应的积分倍数。使用优惠券、折扣券及其他优惠形式抵扣的金额，不属于实际支付金额，不予累计积分。具体倍数和活动条件以锦江官网及锦江荟 App 公示为准。\n\n操作时请保留订单、房价和优惠抵扣记录，并把可确认的规则版本与来源一起保存。", tags: ["积分", "基础规则", "来源核对"], publicationStatus: "published", verificationStatus: "official_verified", publishedAt: new Date("2026-10-10T00:00:00+08:00") }).onConflictDoNothing();
  await db.insert(evidence).values({ id: "50000000-0000-4000-8000-000000000003", sourceLabel: "锦江荟 App 软件许可及服务协议", sourceUrl: "https://h5.bestwehotel.com/view/f42D5E7717", sourceKind: "official", originalPublishedAt: null, capturedAt: new Date("2026-10-10T00:00:00+08:00"), verifiedAt: new Date("2026-10-10T00:00:00+08:00"), verificationStatus: "official_verified", excerpt: "会员实际获得积分＝实际支付金额×适用板块及会员等级对应的积分倍数；优惠抵扣金额不属于实际支付金额，不予累计。", scope: "基础积分获取" }).onConflictDoNothing();
  await db.insert(guideVersions).values({ guideId, version: 1, snapshot: { title: "锦江荟基础积分获取：先确认实际支付金额" }, revisionReason: "首批官方资料核实", actor: "seed" }).onConflictDoNothing();
  await db.insert(guideEvidence).values({ guideId, evidenceId: "50000000-0000-4000-8000-000000000003" }).onConflictDoNothing();
  await db.insert(guideRuleVersions).values({ guideId, ruleVersionId: realVersionId }).onConflictDoNothing();
  await db.insert(auditLogs).values({ operation: "seed.verified_content", entityType: "promotion", entityId: realPromotionId, changedFields: ["official_source", "published_content"] }).onConflictDoNothing();
  await db.insert(auditLogs).values({ operation: "seed.verified_content", entityType: "guide", entityId: guideId, changedFields: ["official_source", "published_content"] }).onConflictDoNothing();
}
