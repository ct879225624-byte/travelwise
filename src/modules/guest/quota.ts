import { and, count, eq, type SQL } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { getDatabase } from "@/db/client";
import { bookingPlans, bookingQuoteImports, bookingQuotes, pointBatches, pointTransactions, savedScenarios } from "@/db/schema";
import type { Actor } from "@/modules/personal/auth";

export const GUEST_LIMITS = { bookingPlans: 5, quotesPerPlan: 20, quoteImports: 10, pointBatches: 30, pointTransactions: 100, scenarios: 20 } as const;
export const GUEST_LIMIT_LABELS: Record<keyof typeof GUEST_LIMITS, string> = {
  bookingPlans: "比价方案", quotesPerPlan: "报价", quoteImports: "导入草稿", pointBatches: "积分批次", pointTransactions: "积分流水", scenarios: "计算方案",
};

function scopeFor(kind: keyof typeof GUEST_LIMITS, ownerId: string, planId?: string): [PgTable, SQL | undefined] {
  switch (kind) {
    case "bookingPlans": return [bookingPlans, eq(bookingPlans.ownerId, ownerId)];
    case "quotesPerPlan": return [bookingQuotes, and(eq(bookingQuotes.ownerId, ownerId), eq(bookingQuotes.bookingPlanId, planId ?? ""))];
    case "quoteImports": return [bookingQuoteImports, eq(bookingQuoteImports.ownerId, ownerId)];
    case "pointBatches": return [pointBatches, eq(pointBatches.ownerId, ownerId)];
    case "pointTransactions": return [pointTransactions, eq(pointTransactions.ownerId, ownerId)];
    case "scenarios": return [savedScenarios, eq(savedScenarios.ownerId, ownerId)];
  }
}

// Owners are unlimited; guests get fixed sandbox caps. The Chinese message passes through apiError unchanged.
// ponytail: count-then-insert, 并发下可能超 1 条；需要硬上限时改为行锁或约束
export async function assertGuestQuota(actor: Actor, kind: keyof typeof GUEST_LIMITS, scope?: { planId: string }): Promise<void> {
  if (actor.kind !== "guest") return;
  const [table, where] = scopeFor(kind, actor.id, scope?.planId);
  const [row] = await getDatabase().select({ n: count() }).from(table).where(where);
  const limit = GUEST_LIMITS[kind];
  if (row.n >= limit) throw new Error(`试用版已达上限：${GUEST_LIMIT_LABELS[kind]}最多 ${limit} 个`);
}
