import "server-only";
import { randomUUID } from "node:crypto";
import { and, count, gte, inArray, lte, sql } from "drizzle-orm";
import { getDatabase } from "@/db/client";
import { analyticsEvents, type AnalyticsEventName } from "@/db/schema";
import { getOwner, type Actor } from "@/modules/personal/auth";

export type AnalyticsEvent = AnalyticsEventName;
// Anonymous session id only; it is never linked to a guest owner, an IP, a user agent or an email.
export const SID_COOKIE = "tw_sid";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = 864e5;

export async function recordEvent(event: AnalyticsEvent, ctx: { sessionId: string; actor: "anonymous" | "guest" }): Promise<void> {
  try {
    await getDatabase().insert(analyticsEvents).values({ sessionId: ctx.sessionId, actor: ctx.actor, event });
  } catch {
    // Analytics must never break the user's action, and the error may carry SQL parameters.
    console.error("Analytics event was not recorded");
  }
}

function sessionIdFrom(request: Request): string | null {
  const value = request.headers.get("cookie")?.split(";").map((part) => part.trim().split("=")).find(([name]) => name === SID_COOKIE)?.[1];
  return value && UUID.test(value) ? value : null;
}

// Server-side events after a successful write. The admin Owner is never recorded; no tw_sid means no record.
export async function trackForRequest(request: Request, event: AnalyticsEvent, actor: Actor | null): Promise<void> {
  if (actor?.kind === "owner") return;
  const sessionId = sessionIdFrom(request);
  if (!sessionId) return;
  await recordEvent(event, { sessionId, actor: actor ? "guest" : "anonymous" });
}

// Page-view beacons. Returns a new session id when the caller must set the tw_sid cookie.
export async function trackBeacon(request: Request, event: AnalyticsEvent): Promise<{ newSessionId: string | null }> {
  let actor: Actor | null = null;
  try { actor = await getOwner(); } catch { /* identity lookup failure: count as anonymous */ }
  if (actor?.kind === "owner") return { newSessionId: null };
  const existing = sessionIdFrom(request);
  const sessionId = existing ?? randomUUID();
  await recordEvent(event, { sessionId, actor: actor ? "guest" : "anonymous" });
  return { newSessionId: existing ? null : sessionId };
}

const FUNNEL: { step: AnalyticsEvent; events: AnalyticsEvent[] }[] = [
  { step: "home_view", events: ["home_view"] },
  { step: "sandbox_start", events: ["sandbox_start"] },
  { step: "booking_view", events: ["booking_view"] },
  { step: "quote_added", events: ["quote_added", "quote_import_used"] },
  { step: "comparison_viewed", events: ["comparison_viewed"] },
];

// A session counts at a step only if it also reached every earlier step inside the window.
// Aggregated in SQL so the result is always five numbers, however many sessions the window holds.
export async function funnel(days: 7 | 30, now = new Date()): Promise<{ step: AnalyticsEvent; sessions: number }[]> {
  const reached = sql.join(FUNNEL.map(({ events }, i) => sql`bool_or(${inArray(analyticsEvents.event, events)}) AS ${sql.raw(`s${i}`)}`), sql`, `);
  const counts = sql.join(FUNNEL.map((_, i) => sql.raw(`count(*) FILTER (WHERE ${FUNNEL.slice(0, i + 1).map((__, j) => `s${j}`).join(" AND ")})::int AS c${i}`)), sql`, `);
  const [row] = await getDatabase().execute(sql`SELECT ${counts} FROM (SELECT ${reached} FROM ${analyticsEvents}
    WHERE ${gte(analyticsEvents.occurredAt, new Date(now.getTime() - days * DAY))} GROUP BY ${analyticsEvents.sessionId}) per_session`) as unknown as Record<string, number>[];
  return FUNNEL.map(({ step }, i) => ({ step, sessions: Number(row[`c${i}`]) }));
}

export async function dailyCounts(days: 7 | 30, now = new Date()): Promise<{ day: string; event: AnalyticsEvent; count: number }[]> {
  const day = sql<string>`to_char(${analyticsEvents.occurredAt} AT TIME ZONE 'Asia/Hong_Kong', 'YYYY-MM-DD')`;
  const rows = await getDatabase().select({ day, event: analyticsEvents.event, count: count() }).from(analyticsEvents)
    .where(and(gte(analyticsEvents.occurredAt, new Date(now.getTime() - days * DAY)), lte(analyticsEvents.occurredAt, now)))
    .groupBy(day, analyticsEvents.event).orderBy(sql`1 desc`, analyticsEvents.event);
  return rows.map((row) => ({ day: row.day, event: row.event, count: Number(row.count) }));
}
