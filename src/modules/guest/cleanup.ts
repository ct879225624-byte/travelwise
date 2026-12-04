import { and, eq, inArray, lt, type SQL } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type { Database } from "@/db/client";
import { actionTasks, actions, analyticsEvents, auditLogs, bookingPlans, bookingQuoteImports, bookingQuotes, opportunityProfiles, owners, personalReminders, pointBatches, pointTransactions, rewardRecords, savedScenarios, wallets } from "@/db/schema";

// Children before parents (all owner FKs are NO ACTION): quotes→imports→plans; rewards→tasks→transactions→actions→batches→wallets.
const OWNED: [PgTable, PgColumn][] = [
  [bookingQuotes, bookingQuotes.ownerId], [bookingQuoteImports, bookingQuoteImports.ownerId], [bookingPlans, bookingPlans.ownerId],
  [rewardRecords, rewardRecords.ownerId], [actionTasks, actionTasks.ownerId], [pointTransactions, pointTransactions.ownerId],
  [actions, actions.ownerId], [pointBatches, pointBatches.ownerId], [savedScenarios, savedScenarios.ownerId],
  [opportunityProfiles, opportunityProfiles.ownerId], [personalReminders, personalReminders.ownerId], [wallets, wallets.ownerId],
  [auditLogs, auditLogs.actorOwnerId],
];

// Deletes guest owners and everything they own. Only rows with kind='guest' can ever be selected, and every DELETE
// re-checks that through a subquery, so an Owner id passed in (or a bug upstream) deletes nothing.
export async function deleteGuestOwners(db: Database, target: { expiredBefore: Date } | { ownerIds: string[] }, batchSize = 200): Promise<{ owners: number }> {
  if ("ownerIds" in target && target.ownerIds.length === 0) return { owners: 0 };
  return db.transaction(async (tx) => {
    const scope: SQL = "expiredBefore" in target ? lt(owners.expiresAt, target.expiredBefore) : inArray(owners.id, target.ownerIds);
    // FOR UPDATE blocks concurrent inserts that reference these owners until the delete commits.
    const ids = (await tx.select({ id: owners.id }).from(owners).where(and(eq(owners.kind, "guest"), scope)).limit(batchSize).for("update")).map((row) => row.id);
    if (ids.length === 0) return { owners: 0 };
    const guests = () => tx.select({ id: owners.id }).from(owners).where(and(inArray(owners.id, ids), eq(owners.kind, "guest")));
    for (const [table, column] of OWNED) await tx.delete(table).where(inArray(column, guests()));
    const deleted = await tx.delete(owners).where(and(inArray(owners.id, ids), eq(owners.kind, "guest"))).returning({ id: owners.id });
    return { owners: deleted.length };
  });
}

export async function deleteOldAnalyticsEvents(db: Database, before: Date): Promise<number> {
  return (await db.delete(analyticsEvents).where(lt(analyticsEvents.occurredAt, before)).returning({ id: analyticsEvents.id })).length;
}
