import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "../src/db/schema";
import { requireDatabaseUrl } from "../src/shared/env";
import { deleteGuestOwners, deleteOldAnalyticsEvents } from "../src/modules/guest/cleanup";

// Own connection instead of src/db/client: that module is "server-only" and cannot load outside Next.
const client = postgres(requireDatabaseUrl(), { max: 1, connect_timeout: 5, connection: { timezone: "UTC" } });
const BATCH = 200;
const EVENT_RETENTION_MS = 180 * 24 * 3600e3;

try {
  const db = drizzle(client, { schema });
  const ranAt = new Date();
  let guests = 0;
  // One transaction per batch; stop when a batch comes back short.
  for (;;) {
    const { owners } = await deleteGuestOwners(db, { expiredBefore: ranAt }, BATCH);
    guests += owners;
    if (owners < BATCH) break;
  }
  const events = await deleteOldAnalyticsEvents(db, new Date(ranAt.getTime() - EVENT_RETENTION_MS));
  console.log(JSON.stringify({ ranAt: ranAt.toISOString(), guests, events }));
} catch (error) {
  console.error("Guest cleanup failed", error instanceof Error ? error.message.split("\n")[0].slice(0, 200) : "unknown");
  process.exitCode = 1;
} finally {
  await client.end();
}
