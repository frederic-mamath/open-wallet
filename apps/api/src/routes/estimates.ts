import { type Estimate, type EstimateInput, estimateInputSchema } from "@open-wallet/shared";
import { and, asc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { findOrCreateCategory } from "../categories";
import type { Database, Executor } from "../db/client";
import { category, estimate } from "../db/schema";

const paramsSchema = z.object({ id: z.uuid() });

export function estimateRoutes(app: FastifyInstance, db: Database) {
  app.get("/estimates", async (request) => listEstimates(db, request.userId));

  /** Each category has one estimate per currency, so saving again replaces it. */
  app.put("/estimates", async (request, reply) => {
    await saveEstimate(db, request.userId, estimateInputSchema.parse(request.body));
    return reply.code(204).send();
  });

  app.delete("/estimates/:id", async (request, reply) => {
    const { id } = paramsSchema.parse(request.params);
    const { rowCount } = await db
      .delete(estimate)
      .where(and(eq(estimate.id, id), eq(estimate.userId, request.userId)));
    if (!rowCount) return reply.code(404).send({ message: "Estimate not found" });
    return reply.code(204).send();
  });
}

export function listEstimates(db: Executor, userId: string): Promise<Estimate[]> {
  return db
    .select({
      id: estimate.id,
      category: category.name,
      amountMinor: estimate.amountMinor,
      currency: estimate.currency,
    })
    .from(estimate)
    .innerJoin(category, eq(category.id, estimate.categoryId))
    .where(eq(estimate.userId, userId))
    .orderBy(asc(category.name), asc(estimate.currency));
}

export async function saveEstimate(db: Executor, userId: string, input: EstimateInput) {
  const { category: name, amountMinor, currency } = input;
  const categoryId = await findOrCreateCategory(db, userId, name);
  await db
    .insert(estimate)
    .values({ userId, categoryId, amountMinor, currency })
    .onConflictDoUpdate({
      target: [estimate.categoryId, estimate.currency],
      set: { amountMinor },
    });
}
