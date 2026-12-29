import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import * as schema from "./schema";

export async function connectDatabase(url: string, migrationsFolder: URL) {
  const pool = new pg.Pool({ connectionString: url });
  // Without a listener, a dropped idle connection would crash the process.
  pool.on("error", (error) => console.error("Idle database connection failed", error));
  const db = drizzle(pool, { schema });
  await migrate(db, { migrationsFolder: fileURLToPath(migrationsFolder) });
  return { db, close: () => pool.end() };
}
export type Database = Awaited<ReturnType<typeof connectDatabase>>["db"];
/** The database, or a transaction on it. */
export type Executor = Database | Parameters<Parameters<Database["transaction"]>[0]>[0];
