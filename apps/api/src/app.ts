import fastifyStatic from "@fastify/static";
import { sql } from "drizzle-orm";
import Fastify, { type FastifyServerOptions } from "fastify";
import { ZodError } from "zod";
import { type Auth, CLIENT_IP_HEADER, hasOwner } from "./auth";
import type { Database } from "./db/client";
import { accountRoutes } from "./routes/accounts";
import { dataRoutes } from "./routes/data";
import { estimateRoutes } from "./routes/estimates";
import { incomeRoutes } from "./routes/incomes";
import { subscriptionRoutes } from "./routes/subscriptions";
import { transactionRoutes } from "./routes/transactions";

declare module "fastify" {
  interface FastifyRequest {
    /** Signed-in user. Only set on routes inside the protected scope below. */
    userId: string;
  }
}

interface AppOptions {
  db: Database;
  auth: Auth;
  appUrl: string;
  webRoot?: string;
  server?: FastifyServerOptions;
}

function toHeaders(raw: Record<string, string | string[] | undefined>): Headers {
  const headers = new Headers();
  for (const [name, value] of Object.entries(raw)) {
    if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(", ") : value);
  }
  return headers;
}

export async function buildApp({ db, auth, appUrl, webRoot, server }: AppOptions) {
  const app = Fastify(server);
  app.decorateRequest("userId", "");

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ZodError) {
      return reply.code(400).send({
        message: "Invalid input",
        issues: error.issues.map(({ path, message }) => ({ path: path.join("."), message })),
      });
    }
    const status = (error as { statusCode?: number }).statusCode ?? 500;
    if (status < 500) return reply.code(status).send({ message: (error as Error).message });
    request.log.error(error);
    return reply.code(500).send({ message: "Something went wrong" });
  });

  app.get("/api/health", async () => {
    await db.execute(sql`select 1`);
    return { status: "ok" };
  });

  app.get("/api/setup", async () => ({ needsOwner: !(await hasOwner(db)) }));

  app.route({
    method: ["GET", "POST"],
    url: "/api/auth/*",
    async handler(request, reply) {
      const headers = toHeaders(request.headers);
      // The body is re-serialised below, so its original length no longer applies.
      headers.delete("content-length");
      headers.set(CLIENT_IP_HEADER, request.ip);
      const response = await auth.handler(
        new Request(new URL(request.url, appUrl), {
          method: request.method,
          headers,
          body: request.body ? JSON.stringify(request.body) : undefined,
        }),
      );
      reply.code(response.status);
      response.headers.forEach((value, name) => {
        reply.header(name, value);
      });
      return reply.send(response.body ? await response.text() : null);
    },
  });

  // Everything registered in this scope requires a session.
  await app.register(
    async (scope) => {
      scope.addHook("onRequest", async (request, reply) => {
        const session = await auth.api.getSession({ headers: toHeaders(request.headers) });
        if (!session) return reply.code(401).send({ message: "Sign in first" });
        request.userId = session.user.id;
      });
      accountRoutes(scope, db);
      subscriptionRoutes(scope, db);
      incomeRoutes(scope, db);
      estimateRoutes(scope, db);
      transactionRoutes(scope, db);
      dataRoutes(scope, db);
    },
    { prefix: "/api" },
  );

  if (webRoot) await app.register(fastifyStatic, { root: webRoot });

  app.setNotFoundHandler((request, reply) => {
    // Page URLs are handled by the frontend router.
    if (webRoot && request.method === "GET" && !/^\/(api|assets)\//.test(request.url)) {
      return reply.sendFile("index.html");
    }
    return reply.code(404).send({ message: "Not found" });
  });

  return app;
}
