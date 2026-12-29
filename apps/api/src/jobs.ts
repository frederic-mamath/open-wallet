import { lt } from "drizzle-orm";
import { PgBoss } from "pg-boss";
import type { Database } from "./db/client";
import { session } from "./db/schema";

const PURGE_SESSIONS = "purge-expired-sessions";

/** Background jobs, stored in Postgres. Future bank syncs belong here. */
export async function startJobs(databaseUrl: string, db: Database): Promise<PgBoss> {
  const boss = new PgBoss(databaseUrl);
  boss.on("error", (error) => console.error("Job queue error", error));
  await boss.start();

  await boss.createQueue(PURGE_SESSIONS);
  await boss.work(PURGE_SESSIONS, async () => {
    await db.delete(session).where(lt(session.expiresAt, new Date()));
  });
  await boss.schedule(PURGE_SESSIONS, "0 3 * * *");

  return boss;
}
