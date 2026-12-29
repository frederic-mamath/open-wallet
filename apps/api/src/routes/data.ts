import { type ExportFile, exportFileSchema } from "@open-wallet/shared";
import { asc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { findOrCreateCategory } from "../categories";
import type { Database } from "../db/client";
import { bankAccount, category, estimate, income, subscription } from "../db/schema";
import { listEstimates, saveEstimate } from "./estimates";

export function dataRoutes(app: FastifyInstance, db: Database) {
  app.get("/export", async (request, reply): Promise<ExportFile> => {
    const { userId } = request;
    const accounts = await db
      .select()
      .from(bankAccount)
      .where(eq(bankAccount.userId, userId))
      .orderBy(asc(bankAccount.name));
    const incomes = await db
      .select()
      .from(income)
      .where(eq(income.userId, userId))
      .orderBy(asc(income.name));
    const subscriptions = await db
      .select({ row: subscription, category: category.name })
      .from(subscription)
      .innerJoin(category, eq(category.id, subscription.categoryId))
      .where(eq(subscription.userId, userId))
      .orderBy(asc(subscription.name));

    const day = new Date().toISOString().slice(0, 10);
    reply.header("content-disposition", `attachment; filename="open-wallet-${day}.json"`);
    // Parsing drops internal fields such as ids, which mean nothing in another installation.
    return exportFileSchema.parse({
      app: "open-wallet",
      version: 1,
      accounts: accounts.map((a) => ({ ...a, institution: a.institution ?? undefined })),
      incomes,
      subscriptions: subscriptions.map((s) => ({ ...s.row, category: s.category })),
      estimates: await listEstimates(db, userId),
    });
  });

  /** Replaces everything the owner has entered. If any part fails, nothing changes. */
  app.post("/import", async (request, reply) => {
    const file = exportFileSchema.parse(request.body);
    const { userId } = request;
    await db.transaction(async (tx) => {
      await tx.delete(subscription).where(eq(subscription.userId, userId));
      await tx.delete(estimate).where(eq(estimate.userId, userId));
      await tx.delete(income).where(eq(income.userId, userId));
      await tx.delete(bankAccount).where(eq(bankAccount.userId, userId));
      await tx.delete(category).where(eq(category.userId, userId));

      for (const values of file.accounts)
        await tx.insert(bankAccount).values({ ...values, userId });
      for (const values of file.incomes) await tx.insert(income).values({ ...values, userId });
      for (const { category: name, ...values } of file.subscriptions) {
        const categoryId = await findOrCreateCategory(tx, userId, name);
        await tx.insert(subscription).values({ ...values, userId, categoryId });
      }
      for (const values of file.estimates) await saveEstimate(tx, userId, values);
    });
    return reply.code(204).send();
  });
}
