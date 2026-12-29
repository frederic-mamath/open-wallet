import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.url(),
  BETTER_AUTH_SECRET: z.string().min(32, "must be at least 32 characters"),
  /** Public URL of the app, as typed in the browser. */
  APP_URL: z.url(),
  PORT: z.coerce.number().int().default(3000),
  /** Set to true only behind a reverse proxy, so its X-Forwarded-For is believed. */
  TRUST_PROXY: z.stringbool().default(false),
  /** Folder with the built frontend. Unset in development, where Vite serves it. */
  WEB_ROOT: z.string().optional(),
});
export type Env = z.infer<typeof envSchema>;

export function loadEnv(): Env {
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    throw new Error(`Invalid configuration:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
