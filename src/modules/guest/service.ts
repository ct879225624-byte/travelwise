import { and, count, eq, gt } from "drizzle-orm";
import { getDatabase } from "@/db/client";
import { owners } from "@/db/schema";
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
  await deleteGuestOwners(getDatabase(), { ownerIds: [actor.id] });
  return createGuest();
}
