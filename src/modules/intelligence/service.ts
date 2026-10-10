import "server-only";
import { readEnvironment } from "@/shared/env";
import { getDatabase } from "@/db/client";
import { demoPromotions } from "./demo";
import { slugSchema } from "./model";
import { queryPublishedPromotions } from "./queries";

export async function listPromotions(options: { search?: string; category?: string } = {}) {
  if (readEnvironment().source === "demo") return structuredClone(demoPromotions);
  return queryPublishedPromotions(getDatabase(), { ...options, includeDemo: process.env.NODE_ENV !== "production" });
}

export async function getPromotion(slug: string) {
  const parsed = slugSchema.safeParse(slug);
  if (!parsed.success) return null;
  if (readEnvironment().source === "demo") return structuredClone(demoPromotions.find((item) => item.slug === parsed.data) ?? null);
  const rows = await queryPublishedPromotions(getDatabase(), { slug: parsed.data, includeDemo: process.env.NODE_ENV !== "production" });
  return rows[0] ?? null;
}
