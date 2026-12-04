import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { and, eq, gt, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { getDatabase } from "@/db/client";
import { owners } from "@/db/schema";
import { getAdmin } from "@/modules/admin/auth";
import { GUEST_COOKIE, verifyGuestCookie } from "@/modules/guest/cookie";

export type Actor = { id: string; kind: "owner" | "guest"; expiresAt: Date | null };

export class PersonalUnauthorizedError extends Error {}
export class PersonalForbiddenError extends Error {}

const forcedActor = new AsyncLocalStorage<Actor>();

// Only for seeding guest data and tests: inside fn, getOwner() returns actor without checking the request.
export function withOwner<T>(actor: Actor, fn: () => Promise<T>): Promise<T> {
  return forcedActor.run(actor, fn);
}

export async function getOwner(): Promise<Actor | null> {
  const forced = forcedActor.getStore();
  if (forced) return forced;
  const admin = await getAdmin();
  const db = getDatabase();
  if (admin) {
    await db.insert(owners).values({ authSubject: admin.email }).onConflictDoNothing({ target: owners.authSubject });
    const rows = await db.select({ id: owners.id }).from(owners).where(eq(owners.authSubject, admin.email)).limit(1);
    return rows[0] ? { id: rows[0].id, kind: "owner", expiresAt: null } : null;
  }
  const secret = process.env.AUTH_SECRET;
  if (!secret) return null;
  const token = verifyGuestCookie((await cookies()).get(GUEST_COOKIE)?.value, secret);
  if (!token) return null;
  // The signed cookie only names a candidate; the row must still be a live guest.
  const rows = await db.select({ id: owners.id, expiresAt: owners.expiresAt }).from(owners)
    .where(and(eq(owners.id, token.ownerId), eq(owners.kind, "guest"), gt(owners.expiresAt, sql`now()`))).limit(1);
  return rows[0] ? { id: rows[0].id, kind: "guest", expiresAt: rows[0].expiresAt } : null;
}

export async function requireOwner(): Promise<Actor> {
  const owner = await getOwner();
  if (!owner) throw new PersonalUnauthorizedError("Owner authentication required");
  return owner;
}
