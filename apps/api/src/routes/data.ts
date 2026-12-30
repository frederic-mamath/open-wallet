import { type ExportFile, exportFileSchema } from "@open-wallet/shared";
import { asc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { findOrCreateCategory } from "../categories";
import type { Database } from "../db/client";
import {
  bankAccount,
  category,
  estimate,
  income,
  payeeRule,
  subscription,
  transaction,
} from "../db/schema";
import { listEstimates, saveEstimate } from "./estimates";

export function dataRoutes(app: FastifyInstance, db: Database) {
  app.get("/export", async (request, reply): Promise<ExportFile> => {
    const { userId } = request;
    const accounts = await db
      .select()
      .from(bankAccount)
      .where(eq(bankAccount.userId, userId))
      .orderBy(asc(bankAccount.name));
    const position = new Map(accounts.map(({ id }, index) => [id, index]));
    const transactions = await db
      .select({ row: transaction, category: category.name })
      .from(transaction)
      .innerJoin(bankAccount, eq(bankAccount.id, transaction.bankAccountId))
      .leftJoin(category, eq(category.id, transaction.categoryId))
      .where(eq(bankAccount.userId, userId))
      .orderBy(asc(transaction.bookedOn), asc(transaction.id));
    const payeeRules = await db
      .select({ payee: payeeRule.payee, kind: payeeRule.kind, category: category.name })
      .from(payeeRule)
      .leftJoin(category, eq(category.id, payeeRule.categoryId))
      .where(eq(payeeRule.userId, userId))
      .orderBy(asc(payeeRule.payee));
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
      transactions: transactions.map(({ row, category }) => ({
        ...row,
        category,
        account: position.get(row.bankAccountId),
      })),
      payeeRules,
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
      await tx.delete(payeeRule).where(eq(payeeRule.userId, userId));
      // Takes the accounts' transactions with it.
      await tx.delete(bankAccount).where(eq(bankAccount.userId, userId));
      await tx.delete(category).where(eq(category.userId, userId));

      const accountIds: string[] = [];
      for (const values of file.accounts) {
        const [created] = await tx
          .insert(bankAccount)
          .values({ ...values, userId })
          .returning({ id: bankAccount.id });
        if (created) accountIds.push(created.id);
      }
      for (const values of file.incomes) await tx.insert(income).values({ ...values, userId });
      for (const { category: name, ...values } of file.subscriptions) {
        const categoryId = await findOrCreateCategory(tx, userId, name);
        await tx.insert(subscription).values({ ...values, userId, categoryId });
      }
      for (const values of file.estimates) await saveEstimate(tx, userId, values);

      const categoryIds = new Map<string, string>();
      const categoryId = async (name: string | null) => {
        if (!name) return null;
        const known = categoryIds.get(name) ?? (await findOrCreateCategory(tx, userId, name));
        categoryIds.set(name, known);
        return known;
      };
      for (const { category: name, ...values } of file.payeeRules) {
        await tx
          .insert(payeeRule)
          .values({ ...values, userId, categoryId: await categoryId(name) });
      }
      const rows = [];
      for (const { account, category: name, ...values } of file.transactions) {
        const bankAccountId = accountIds[account];
        if (!bankAccountId) {
          throw Object.assign(new Error("A transaction points to an account the file lacks."), {
            statusCode: 400,
          });
        }
        rows.push({ ...values, bankAccountId, categoryId: await categoryId(name) });
      }
      for (let start = 0; start < rows.length; start += 500) {
        await tx.insert(transaction).values(rows.slice(start, start + 500));
      }
    });
    return reply.code(204).send();
  });
}
