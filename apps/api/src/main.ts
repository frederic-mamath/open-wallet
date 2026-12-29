import { buildApp } from "./app";
import { createAuth } from "./auth";
import { connectDatabase } from "./db/client";
import { loadEnv } from "./env";
import { startJobs } from "./jobs";

const env = loadEnv();
const { db, close } = await connectDatabase(
  env.DATABASE_URL,
  new URL("../drizzle", import.meta.url),
);
const auth = createAuth(db, { appUrl: env.APP_URL, secret: env.BETTER_AUTH_SECRET });
const jobs = await startJobs(env.DATABASE_URL, db);
const app = await buildApp({
  db,
  auth,
  appUrl: env.APP_URL,
  webRoot: env.WEB_ROOT,
  server: { logger: true, trustProxy: env.TRUST_PROXY },
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, async () => {
    await app.close();
    await jobs.stop();
    await close();
    process.exit(0);
  });
}

await app.listen({ port: env.PORT, host: "0.0.0.0" });
