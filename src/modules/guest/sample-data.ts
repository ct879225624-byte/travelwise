import { eq } from "drizzle-orm";
import { getDatabase } from "@/db/client";
import { programs } from "@/db/schema";
import { addBookingQuote, createBookingPlan } from "@/modules/booking/service";
import { addPoints, saveScenario, upsertMembership } from "@/modules/personal/service";

const PROGRAM = "jinjiang-rewards";
const DAY = 864e5;

// Runs inside withOwner(guest): every write goes through the real services, so guests get exactly the data rules an Owner gets.
// Values are obviously fictional ("示例"), never real quotes.
export async function seedGuestSampleData(now: Date): Promise<void> {
  const at = (days: number) => new Date(now.getTime() + days * DAY).toISOString();
  const hasProgram = (await getDatabase().select({ id: programs.id }).from(programs).where(eq(programs.code, PROGRAM)).limit(1)).length > 0;
  if (hasProgram) {
    await upsertMembership({ programCode: PROGRAM, membershipTier: "金卡", tierExpiresAt: at(180), notes: "示例会员资料，可随意修改" });
    const batches = [
      { source: "示例：上海入住积分", points: "3000", earnedAt: at(-60), expiresAt: at(20) },
      { source: "示例：杭州入住积分", points: "5000", earnedAt: at(-30), expiresAt: at(200) },
      { source: "示例：活动奖励积分", points: "1200", earnedAt: at(-10), expiresAt: at(300) },
      { source: "示例：信用卡转入积分", points: "800", earnedAt: at(-5), expiresAt: at(365) },
    ];
    for (const [index, batch] of batches.entries()) {
      await addPoints({ programCode: PROGRAM, ...batch, expiryStatus: "known", sourceType: "other", idempotencyKey: `guest-sample-points-${index}` });
    }
  }

  const stay = { checkIn: at(14), checkOut: at(15), roomType: "高级大床房", guests: 2 };
  const same = { ...stay, breakfast: "含双早", cancellationPolicy: "入住前一天 18:00 前免费取消" };
  const { plan } = await createBookingPlan({ hotelName: "示例酒店 · 上海", city: "上海", ...same, notes: "示例方案：两条同条件报价，可以直接比出哪个更划算", idempotencyKey: "guest-sample-plan-strict" });
  const quote = { ...same, quotedAt: at(0), pointsUsed: "0", pointValue: "0.03" };
  await addBookingQuote(plan.id, { ...quote, channel: "示例渠道 A（酒店官网）", originalPrice: "688.00", taxes: "0.00", pointsEarned: "1376", notes: "示例报价", idempotencyKey: "guest-sample-quote-a" });
  await addBookingQuote(plan.id, { ...quote, channel: "示例渠道 B（在线旅行平台）", originalPrice: "652.00", taxes: "0.00", pointsEarned: "0", notes: "示例报价", idempotencyKey: "guest-sample-quote-b" });

  const { plan: odd } = await createBookingPlan({ hotelName: "示例酒店 · 上海（条件不同）", city: "上海", ...same, notes: "示例方案：早餐和退改条件不同的报价，不能直接比价", idempotencyKey: "guest-sample-plan-odd" });
  await addBookingQuote(odd.id, { ...quote, breakfast: "不含早", cancellationPolicy: "不可取消", channel: "示例渠道 C（限时特价）", originalPrice: "599.00", taxes: "0.00", pointsEarned: "0", notes: "示例报价：不含早、不可取消", idempotencyKey: "guest-sample-quote-c" });

  await saveScenario({
    name: "示例：会员价 vs 多倍积分价", notes: "示例计算方案，可在计算器里重新计算", calculatorType: "rate-comparison",
    inputSnapshot: { standardCash: "688.00", standardPoints: "1376", bonusCash: "728.00", bonusPoints: "4368", pointValue: "0.03", source: "示例报价", hotel: "示例酒店 · 上海", room: "高级大床房", breakfast: "含双早", cancellation: "可取消", bonusCancellation: "可取消" },
    result: { note: "示例结果：多花 40 元换 2992 积分，按每分 0.03 元估值约 89.76 元" },
    quoteSource: "示例报价", pointValueMicros: "30000", idempotencyKey: "guest-sample-scenario",
  });
}
