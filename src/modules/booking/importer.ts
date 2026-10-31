import { createHash } from "node:crypto";
import { z } from "zod";

export const quoteImportInputSchema = z.object({
  inputType: z.enum(["text", "csv", "structured"]),
  content: z.string().trim().min(1).max(110_000),
  sourceUrl: z.string().trim().url().max(2000).nullable().optional(),
});

export type ParsedQuote = {
  channel: string; hotelName: string; city: string; hotelKey: string; roomType: string; bedType: string; breakfast: string; guests: string;
  checkIn: string; checkOut: string; currency: string; originalPrice: string; taxes: string; fees: string; discount: string; pointsUsed: string;
  pointsEarned: string; cancellationPolicy: string; paymentType: string; accessScope: string; taxesIncluded: boolean | null; feesIncluded: boolean | null;
  quotedAt: string; sourceUrl: string; uncertainFields: string[]; evidence: Record<string, string>; comparabilityStatus: "partial" | "insufficient";
};

const empty = (): ParsedQuote => ({ channel: "", hotelName: "", city: "", hotelKey: "", roomType: "", bedType: "", breakfast: "", guests: "", checkIn: "", checkOut: "", currency: "", originalPrice: "", taxes: "", fees: "", discount: "", pointsUsed: "0", pointsEarned: "", cancellationPolicy: "", paymentType: "unknown", accessScope: "unknown", taxesIncluded: null, feesIncluded: null, quotedAt: new Date().toISOString(), sourceUrl: "", uncertainFields: [], evidence: {}, comparabilityStatus: "insufficient" });
const clean = (value: string) => value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
const valueAfter = (text: string, labels: string[]) => { const match = text.match(new RegExp(`(?:${labels.join("|")})\\s*[:：]\\s*([^\\n\\r|，,;；]+)`, "i")); return match ? clean(match[1]) : ""; };
const amount = (value: string) => { const match = value.replace(/,/g, "").match(/(?:¥|￥|CNY|人民币|USD|\$|EUR|€)?\s*(\d+(?:\.\d{1,2})?)/i); return match?.[1] ?? ""; };
const toIsoDate = (value: string) => { const match = value.match(/(20\d{2})\s*[年./-]\s*(\d{1,2})\s*[月./-]\s*(\d{1,2})\s*日?/); if (!match) return ""; return `${match[1]}-${match[2].padStart(2, "0")}-${match[3].padStart(2, "0")}`; };
const currencyOf = (text: string) => /(?:人民币|CNY|¥|￥)/i.test(text) ? "CNY" : /(?:美元|USD|\$)/i.test(text) ? "USD" : /(?:欧元|EUR|€)/i.test(text) ? "EUR" : "";

function parseText(input: string, sourceUrl?: string | null): ParsedQuote {
  const text = input.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ").split(/\r?\n/).map((line) => line.trim()).filter(Boolean).join("\n"); const result = empty(); result.sourceUrl = sourceUrl ?? ""; const evidence: Record<string, string> = {};
  const set = (key: keyof ParsedQuote, value: string, label: string) => { if (value) { result[key] = value as never; evidence[key] = label; } };
  set("hotelName", valueAfter(text, ["酒店名称", "酒店", "住宿"]), "原文酒店字段");
  set("city", valueAfter(text, ["城市", "地点", "目的地"]), "原文城市字段");
  set("channel", valueAfter(text, ["渠道", "平台", "来源"]), "原文渠道字段");
  set("roomType", valueAfter(text, ["房型", "房间类型", "房间"]), "原文房型字段");
  set("bedType", valueAfter(text, ["床型", "床"]), "原文床型字段");
  set("breakfast", valueAfter(text, ["早餐", "餐食"]), "原文早餐字段");
  set("cancellationPolicy", valueAfter(text, ["取消", "退改", "退款"]), "原文退改字段");
  set("checkIn", toIsoDate(valueAfter(text, ["入住", "入住日期", "check-in", "checkin"])), "原文入住日期");
  set("checkOut", toIsoDate(valueAfter(text, ["离店", "离店日期", "退房", "check-out", "checkout"])), "原文离店日期");
  const guests = valueAfter(text, ["入住人数", "人数", "成人"]); set("guests", guests.match(/\d+/)?.[0] ?? "", "原文入住人数");
  const total = valueAfter(text, ["总价", "合计", "应付", "最终价格", "价格"]); if (!/每晚|每夜|单晚/i.test(total)) set("originalPrice", amount(total), "原文总价");
  const tax = valueAfter(text, ["税费", "税"]).toLowerCase(); set("taxes", amount(tax), "原文税费");
  const fee = valueAfter(text, ["服务费", "附加费", "费用"]); set("fees", amount(fee), "原文附加费");
  const discount = valueAfter(text, ["优惠券", "优惠", "折扣"]); set("discount", amount(discount), "原文优惠");
  const used = valueAfter(text, ["积分支付", "使用积分", "积分抵扣"]); set("pointsUsed", used.match(/\d+/)?.[0] ?? "0", "原文积分支付");
  const earned = valueAfter(text, ["返积分", "预计积分", "获得积分"]); set("pointsEarned", earned.match(/\d+/)?.[0] ?? "", "原文预计返积分");
  set("currency", currencyOf(text), "原文币种");
  set("quotedAt", (() => { const value = valueAfter(text, ["查询时间", "记录时间", "报价时间"]); const date = value ? new Date(value) : null; return date && !Number.isNaN(date.getTime()) ? date.toISOString() : ""; })(), "原文记录时间");
  result.taxesIncluded = /含税|税费已含|税费包含/i.test(text) ? true : /未含税|税费另付/i.test(text) ? false : null;
  result.feesIncluded = /含服务费|费用已含|含附加费/i.test(text) ? true : /不含服务费|服务费另付/i.test(text) ? false : null;
  if (result.taxesIncluded === true && !result.taxes) result.taxes = "0";
  if (result.feesIncluded === true && !result.fees) result.fees = "0";
  result.paymentType = /到店付|到店付款|前台支付/i.test(text) ? "pay-at-hotel" : /担保/i.test(text) ? "guarantee" : /预付|在线支付/i.test(text) ? "prepay" : "unknown";
  result.accessScope = /会员专享|会员价|会员优惠/i.test(text) ? "member" : /优惠券|券后/i.test(text) ? "coupon" : "public";
  result.hotelKey = result.hotelName && result.city ? `${result.city}|${result.hotelName}` : "";
  result.evidence = evidence;
  result.uncertainFields = ["hotelName", "city", "channel", "checkIn", "checkOut", "roomType", "breakfast", "guests", "originalPrice", "currency", "taxes", "cancellationPolicy"].filter((key) => !result[key as keyof ParsedQuote]);
  if (result.taxesIncluded === null) result.uncertainFields.push("taxesIncluded");
  if (result.feesIncluded === null) result.uncertainFields.push("feesIncluded");
  result.comparabilityStatus = result.uncertainFields.length === 0 && result.paymentType !== "unknown" && result.accessScope !== "unknown" ? "partial" : "insufficient";
  return result;
}

function parseCsv(input: string, sourceUrl?: string | null) {
  const lines = input.split(/\r?\n/).filter((line) => line.trim()).slice(0, 101); if (lines.length > 101) throw new Error("CSV 最多支持 100 行报价");
  const split = (line: string) => line.split(",").map((item) => { const value = clean(item.replace(/^\"|\"$/g, "")); if (/^[=+@]/.test(value)) throw new Error("CSV 含有不允许的公式单元格"); return value; });
  const headers = split(lines[0]); const rows = lines.slice(1).map(split); if (!headers.length || !rows.length) throw new Error("CSV 需要表头和至少一条报价");
  return rows.map((row) => { const text = headers.map((header, index) => `${header}: ${row[index] ?? ""}`).join("\n"); return parseText(text, sourceUrl); });
}

export function parseQuoteImport(input: z.input<typeof quoteImportInputSchema>): ParsedQuote[] {
  const value = quoteImportInputSchema.parse(input); if (value.inputType === "csv") return parseCsv(value.content, value.sourceUrl); if (value.inputType === "structured") { const json = JSON.parse(value.content); return Array.isArray(json) ? json.map((item) => parseText(Object.entries(item as Record<string, unknown>).map(([key, itemValue]) => `${key}: ${String(itemValue ?? "")}`).join("\n"), value.sourceUrl)) : [parseText(Object.entries(json as Record<string, unknown>).map(([key, itemValue]) => `${key}: ${String(itemValue ?? "")}`).join("\n"), value.sourceUrl)]; } return [parseText(value.content, value.sourceUrl)];
}

export function comparabilityKey(input: { hotelKey: string; checkIn: string; checkOut: string; guests: number; roomType: string; bedType?: string | null; breakfast: string; cancellationPolicy: string; currency: string; taxesIncluded: boolean | null; feesIncluded: boolean | null; paymentType: string; accessScope: string; pointsUsed: string; pointsEarned?: string | null }) {
  const canonical = JSON.stringify(Object.fromEntries(Object.entries(input).sort(([a], [b]) => a.localeCompare(b)))); return createHash("sha256").update(canonical).digest("hex");
}

export function importReadiness(fields: ParsedQuote, confirmations: string[]) {
  const required = ["hotelIdentity", "dates", "price", "taxes", "cancellation"];
  const missing = required.filter((key) => !confirmations.includes(key));
  const unknown = fields.uncertainFields.filter((key) => ["hotelName", "city", "checkIn", "checkOut", "originalPrice", "currency", "taxes", "cancellationPolicy", "taxesIncluded", "feesIncluded"].includes(key));
  return missing.length === 0 && unknown.length === 0 && fields.hotelKey && fields.paymentType !== "unknown" && fields.accessScope !== "unknown" ? "strict" as const : fields.hotelKey && fields.checkIn && fields.checkOut && fields.originalPrice ? "partial" as const : "insufficient" as const;
}
