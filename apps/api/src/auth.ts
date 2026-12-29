import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import type { Database } from "./db/client";
import * as schema from "./db/schema";

/** Set by our server from the real connection, never taken from the client. */
export const CLIENT_IP_HEADER = "x-open-wallet-client-ip";

export function createAuth(db: Database, options: { appUrl: string; secret: string }) {
  return betterAuth({
    appName: "Open Wallet",
    baseURL: options.appUrl,
    secret: options.secret,
    telemetry: { enabled: false },
    database: drizzleAdapter(db, { provider: "pg", schema }),
    emailAndPassword: { enabled: true, minPasswordLength: 12 },
    advanced: { ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] } },
    databaseHooks: {
      user: {
        create: {
          // The first visitor becomes the owner, then sign-up closes.
          before: async () => {
            if (await hasOwner(db)) {
              throw new APIError("FORBIDDEN", { message: "Sign-up is closed" });
            }
          },
        },
      },
    },
  });
}
export type Auth = ReturnType<typeof createAuth>;

export async function hasOwner(db: Database): Promise<boolean> {
  return (await db.$count(schema.user)) > 0;
}
