import "server-only";
import { randomUUID } from "node:crypto";
import { and, count, gte, lte, sql } from "drizzle-orm";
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
// ponytail: loads (session, event) pairs for the window into memory; move to SQL if volume grows past a few hundred thousand rows.
export async function funnel(days: 7 | 30, now = new Date()): Promise<{ step: AnalyticsEvent; sessions: number }[]> {
  const rows = await getDatabase().selectDistinct({ sessionId: analyticsEvents.sessionId, event: analyticsEvents.event }).from(analyticsEvents)
    .where(gte(analyticsEvents.occurredAt, new Date(now.getTime() - days * DAY)));
  const reached = new Map<string, Set<AnalyticsEvent>>();
  for (const row of rows) reached.set(row.sessionId, (reached.get(row.sessionId) ?? new Set()).add(row.event));
  let survivors = [...reached.values()];
  return FUNNEL.map(({ step, events }) => {
    survivors = survivors.filter((seen) => events.some((event) => seen.has(event)));
    return { step, sessions: survivors.length };
  });
}

export async function dailyCounts(days: 7 | 30, now = new Date()): Promise<{ day: string; event: AnalyticsEvent; count: number }[]> {
  const day = sql<string>`to_char(${analyticsEvents.occurredAt} AT TIME ZONE 'Asia/Hong_Kong', 'YYYY-MM-DD')`;
  const rows = await getDatabase().select({ day, event: analyticsEvents.event, count: count() }).from(analyticsEvents)
    .where(and(gte(analyticsEvents.occurredAt, new Date(now.getTime() - days * DAY)), lte(analyticsEvents.occurredAt, now)))
    .groupBy(day, analyticsEvents.event).orderBy(sql`1 desc`, analyticsEvents.event);
  return rows.map((row) => ({ day: row.day, event: row.event, count: Number(row.count) }));
}
