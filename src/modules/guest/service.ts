import { and, count, eq, gt } from "drizzle-orm";
import { cookies } from "next/headers";
import { getDatabase } from "@/db/client";
import { owners } from "@/db/schema";
import { getAdmin } from "@/modules/admin/auth";
import { GUEST_COOKIE } from "./cookie";
import { getOwner, withOwner } from "@/modules/personal/auth";
import { deleteGuestOwners } from "./cleanup";
import { seedGuestSampleData } from "./sample-data";

export const GUEST_TTL_MS = 24 * 3600e3;
export const ACTIVE_GUEST_CAP = 300;

export class GuestCapacityError extends Error {
  constructor() { super("试用名额已满，请稍后再来"); }
}

export async function createGuest(now = new Date(), options: { cap?: number } = {}): Promise<{ ownerId: string; expiresAt: Date }> {
  const db = getDatabase();
  // ponytail: count-then-insert; concurrent starts can overshoot the cap by a few. Use an advisory lock if it ever matters.
  const [active] = await db.select({ n: count() }).from(owners).where(and(eq(owners.kind, "guest"), gt(owners.expiresAt, now)));
  if (active.n >= (options.cap ?? ACTIVE_GUEST_CAP)) throw new GuestCapacityError();
  const expiresAt = new Date(now.getTime() + GUEST_TTL_MS);
  const [row] = await db.insert(owners).values({ kind: "guest", expiresAt }).returning({ id: owners.id });
  try {
    await withOwner({ id: row.id, kind: "guest", expiresAt }, () => seedGuestSampleData(now));
  } catch (error) {
    // Never leave a half-seeded identity behind.
    await deleteGuestOwners(db, { ownerIds: [row.id] });
    throw error;
  }
  return { ownerId: row.id, expiresAt };
}

// "重新开始": drop the current guest's sandbox and issue a fresh one. Returns null (and touches nothing) unless the caller is a guest.
export async function resetCurrentGuest(): Promise<{ ownerId: string; expiresAt: Date } | null> {
  const actor = await getOwner();
  if (actor?.kind !== "guest") return null;
  // Only the request that actually deleted the old sandbox may create the new one; parallel resets with one cookie get null.
  if ((await deleteGuestOwners(getDatabase(), { ownerIds: [actor.id] })).owners !== 1) return null;
  return createGuest();
}

export type Visitor = { kind: "anonymous" } | { kind: "admin" } | { kind: "guest"; expiresAt: Date };

// For page chrome (nav, banner, home buttons). Never throws: anything unexpected renders as an anonymous visitor.
export async function currentVisitor(): Promise<Visitor> {
  try {
    if (await getAdmin()) return { kind: "admin" };
    // No guest cookie means no database lookup (keeps DEMO mode and anonymous traffic DB-free).
    if (!(await cookies()).get(GUEST_COOKIE)) return { kind: "anonymous" };
    const actor = await getOwner();
    return actor?.kind === "guest" && actor.expiresAt ? { kind: "guest", expiresAt: actor.expiresAt } : { kind: "anonymous" };
  } catch {
    return { kind: "anonymous" };
  }
}
