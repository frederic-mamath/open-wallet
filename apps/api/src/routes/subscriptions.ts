import { type Subscription, subscriptionInputSchema } from "@open-wallet/shared";
import { and, asc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { findOrCreateCategory } from "../categories";
import type { Database } from "../db/client";
import { category, subscription } from "../db/schema";

const paramsSchema = z.object({ id: z.uuid() });

export function subscriptionRoutes(app: FastifyInstance, db: Database) {
  app.get("/subscriptions", async (request): Promise<Subscription[]> => {
    return db
      .select({
        id: subscription.id,
        name: subscription.name,
        category: category.name,
        amountMinor: subscription.amountMinor,
        currency: subscription.currency,
        frequency: subscription.frequency,
      })
      .from(subscription)
      .innerJoin(category, eq(category.id, subscription.categoryId))
      .where(eq(subscription.userId, request.userId))
      .orderBy(asc(subscription.name));
  });

  app.post("/subscriptions", async (request, reply) => {
    const { category: name, ...values } = subscriptionInputSchema.parse(request.body);
    const { userId } = request;
    const categoryId = await findOrCreateCategory(db, userId, name);
    const [created] = await db
      .insert(subscription)
      .values({ ...values, userId, categoryId })
      .returning({ id: subscription.id });
    return reply.code(201).send(created);
  });

  app.put("/subscriptions/:id", async (request, reply) => {
    const { id } = paramsSchema.parse(request.params);
    const { category: name, ...values } = subscriptionInputSchema.parse(request.body);
    const { userId } = request;
    const categoryId = await findOrCreateCategory(db, userId, name);
    const { rowCount } = await db
      .update(subscription)
      .set({ ...values, categoryId })
      .where(and(eq(subscription.id, id), eq(subscription.userId, userId)));
    if (!rowCount) return reply.code(404).send({ message: "Subscription not found" });
    return reply.code(204).send();
  });

  app.delete("/subscriptions/:id", async (request, reply) => {
    const { id } = paramsSchema.parse(request.params);
    const { rowCount } = await db
      .delete(subscription)
      .where(and(eq(subscription.id, id), eq(subscription.userId, request.userId)));
    if (!rowCount) return reply.code(404).send({ message: "Subscription not found" });
    return reply.code(204).send();
  });
}
