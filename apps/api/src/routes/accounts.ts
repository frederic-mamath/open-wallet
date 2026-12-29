import { type BankAccount, createBankAccountSchema } from "@open-wallet/shared";
import { asc, eq, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { Database } from "../db/client";
import { bankAccount, transaction } from "../db/schema";

export function accountRoutes(app: FastifyInstance, db: Database) {
  app.get("/accounts", async (request): Promise<BankAccount[]> => {
    return db
      .select({
        id: bankAccount.id,
        name: bankAccount.name,
        institution: bankAccount.institution,
        type: bankAccount.type,
        currency: bankAccount.currency,
        balanceMinor:
          sql`${bankAccount.openingBalanceMinor} + coalesce(sum(${transaction.amountMinor}), 0)`.mapWith(
            Number,
          ),
      })
      .from(bankAccount)
      .leftJoin(transaction, eq(transaction.bankAccountId, bankAccount.id))
      .where(eq(bankAccount.userId, request.userId))
      .groupBy(bankAccount.id)
      .orderBy(asc(bankAccount.name));
  });

  app.post("/accounts", async (request, reply) => {
    const input = createBankAccountSchema.parse(request.body);
    const [created] = await db
      .insert(bankAccount)
      .values({ ...input, userId: request.userId })
      .returning({ id: bankAccount.id });
    return reply.code(201).send(created);
  });
}
