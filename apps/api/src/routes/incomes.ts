import { type Income, incomeInputSchema } from "@open-wallet/shared";
import { and, asc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Database } from "../db/client";
import { income } from "../db/schema";

const paramsSchema = z.object({ id: z.uuid() });

export function incomeRoutes(app: FastifyInstance, db: Database) {
  app.get("/incomes", async (request): Promise<Income[]> => {
    return db
      .select({
        id: income.id,
        name: income.name,
        amountMinor: income.amountMinor,
        currency: income.currency,
        frequency: income.frequency,
      })
      .from(income)
      .where(eq(income.userId, request.userId))
      .orderBy(asc(income.name));
  });

  app.post("/incomes", async (request, reply) => {
    const values = incomeInputSchema.parse(request.body);
    const [created] = await db
      .insert(income)
      .values({ ...values, userId: request.userId })
      .returning({ id: income.id });
    return reply.code(201).send(created);
  });

  app.put("/incomes/:id", async (request, reply) => {
    const { id } = paramsSchema.parse(request.params);
    const { rowCount } = await db
      .update(income)
      .set(incomeInputSchema.parse(request.body))
      .where(and(eq(income.id, id), eq(income.userId, request.userId)));
    if (!rowCount) return reply.code(404).send({ message: "Income not found" });
    return reply.code(204).send();
  });

  app.delete("/incomes/:id", async (request, reply) => {
    const { id } = paramsSchema.parse(request.params);
    const { rowCount } = await db
      .delete(income)
      .where(and(eq(income.id, id), eq(income.userId, request.userId)));
    if (!rowCount) return reply.code(404).send({ message: "Income not found" });
    return reply.code(204).send();
  });
}
