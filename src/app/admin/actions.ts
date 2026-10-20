"use server";

import { redirect } from "next/navigation";
import { ZodError } from "zod";
import { getAdmin } from "@/modules/admin/auth";
import { parseLocalInput } from "@/shared/time";
import { promotionInputFromForm, savePromotion, setPromotionStatus, saveGuide, setGuideStatus, saveEvidence, saveRule, setRuleVersionStatus, reviewEvidence } from "@/modules/admin/service";

async function actor() { const admin = await getAdmin(); if (!admin) throw new Error("登录已失效，请重新登录后重试"); return admin.email; }
const verificationValues = ["official_verified", "community", "unverified", "conflict", "reverify"] as const;
const sourceValues = ["official", "community", "other"] as const;
type Verification = typeof verificationValues[number];
const optional = (form: FormData, name: string) => String(form.get(name) || "") || undefined;

function feedback(error: unknown) {
  if (error instanceof ZodError) return { error: "字段格式无效，请检查名称、Slug、日期、关联项和必填内容。" };
  const cause = error instanceof Error && error.cause ? error.cause : error;
  const code = typeof cause === "object" && cause && "code" in cause ? cause.code : undefined;
  if (code === "23505") return { error: "Slug、规则代码或来源网址已存在，请检查现有记录后重试。" };
  if (code === "23503") return { error: "关联的活动、规则或分类不存在，请刷新并重新选择。" };
  if (code === "23514") return { error: "数据未满足约束，请检查日期先后顺序、金额及 DEMO 标记。" };
  if (error instanceof Error && /^(发布.*前必须关联来源证据|登录已失效|规则版本不存在|关联规则不存在|时间)/.test(error.message)) return { error: error.message };
  return { error: "操作未完成。请检查输入、来源证据和数据库连接后重试；原输入仍保留。" };
}

export async function savePromotionAction(form: FormData) {
  let id: string | null;
  try { id = await savePromotion(promotionInputFromForm(form), optional(form, "id") ?? null, await actor()); } catch (error) { return feedback(error); }
  redirect(`/admin/promotions/${id}`);
}
export async function statusPromotionAction(form: FormData) {
  try { await setPromotionStatus(String(form.get("id")), String(form.get("status")) as "draft" | "pending_review" | "published" | "withdrawn" | "archived", await actor()); } catch (error) { return feedback(error); }
  redirect("/admin");
}
export async function saveGuideAction(form: FormData) {
  let id: string | null;
  try {
    const email = await actor(); const verificationStatus = String(form.get("verificationStatus") || "unverified");
    if (!verificationValues.includes(verificationStatus as Verification)) throw new Error("Invalid guide status");
    id = await saveGuide({ slug: String(form.get("slug")), title: String(form.get("title")), summary: String(form.get("summary")), body: String(form.get("body")), categoryId: String(form.get("categoryId")), tags: String(form.get("tags") ?? "").split("\n").filter(Boolean), verificationStatus: verificationStatus as Verification, isDemo: form.get("isDemo") === "true", revisionReason: String(form.get("revisionReason") || "编辑内容") }, optional(form, "id") ?? null, email);
  } catch (error) { return feedback(error); }
  redirect(`/admin/guides/${id}`);
}
export async function statusGuideAction(form: FormData) {
  try { await setGuideStatus(String(form.get("id")), String(form.get("status")) as "draft" | "pending_review" | "published" | "withdrawn" | "archived", await actor()); } catch (error) { return feedback(error); }
  redirect("/admin");
}
export async function saveEvidenceAction(form: FormData) {
  try {
    const email = await actor(); const sourceKind = String(form.get("sourceKind")); const verificationStatus = String(form.get("verificationStatus"));
    if (!sourceValues.includes(sourceKind as typeof sourceValues[number]) || !verificationValues.includes(verificationStatus as Verification)) throw new Error("Invalid evidence status");
    await saveEvidence({ sourceLabel: String(form.get("sourceLabel")), sourceUrl: optional(form, "sourceUrl") ?? null, sourceKind: sourceKind as typeof sourceValues[number], excerpt: String(form.get("excerpt")), scope: String(form.get("scope") || ""), verificationStatus: verificationStatus as Verification, promotionId: optional(form, "promotionId"), guideId: optional(form, "guideId"), ruleVersionId: optional(form, "ruleVersionId"), actor: email });
  } catch (error) { return feedback(error); }
  redirect("/admin/evidence");
}
export async function saveRuleAction(form: FormData) {
  let version: number;
  try {
    const email = await actor(); const verificationStatus = String(form.get("verificationStatus") || "unverified");
    if (!verificationValues.includes(verificationStatus as Verification)) throw new Error("Invalid rule status");
    const timeZone = String(form.get("timeZone") || "Asia/Shanghai");
    const result = await saveRule({ code: String(form.get("code")), name: String(form.get("name")), type: String(form.get("type")), terms: String(form.get("terms") ?? "").split("\n").filter(Boolean), applicability: String(form.get("applicability") ?? "").split("\n").filter(Boolean), validFrom: parseLocalInput(String(form.get("validFrom")), timeZone), validUntil: form.get("validUntil") ? parseLocalInput(String(form.get("validUntil")), timeZone) : undefined, timeZone, verificationStatus: verificationStatus as Verification, revisionReason: String(form.get("revisionReason") || "首次录入"), ruleId: optional(form, "ruleId") }, email);
    version = result.version;
  } catch (error) { return feedback(error); }
  redirect(`/admin/rules?created=${version}`);
}
export async function publishRuleAction(form: FormData) {
  try { await setRuleVersionStatus(String(form.get("id")), await actor()); } catch (error) { return feedback(error); }
  redirect("/admin/rules");
}
export async function reviewEvidenceAction(form: FormData) {
  try { await reviewEvidence(String(form.get("id")), String(form.get("verificationStatus")) as Verification, await actor()); } catch (error) { return feedback(error); }
  redirect("/admin/evidence");
}
