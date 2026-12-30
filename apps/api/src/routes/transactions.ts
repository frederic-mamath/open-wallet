import {
  type BankCsvRow,
  guessPayeeKinds,
  type ImportResult,
  parseBankCsv,
  payeeRuleSchema,
  type Transaction,
} from "@open-wallet/shared";
import { and, asc, desc, eq, inArray, max, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { findOrCreateCategory } from "../categories";
import type { Database, Executor } from "../db/client";
import { bankAccount, category, payeeRule, transaction } from "../db/schema";

const importSchema = z.object({ csv: z.string().min(1) });
/** A year of one account is well under 1 MB. This leaves room for several. */
const MAX_IMPORT_BYTES = 20 * 1024 * 1024;
const BATCH = 500;

export function transactionRoutes(app: FastifyInstance, db: Database) {
  app.get("/transactions", async (request): Promise<Transaction[]> => {
    return db
      .select({
        id: transaction.id,
        bookedOn: transaction.bookedOn,
        label: transaction.label,
        payee: transaction.payee,
        amountMinor: transaction.amountMinor,
        currency: bankAccount.currency,
        account: bankAccount.name,
        kind: transaction.kind,
        category: category.name,
      })
      .from(transaction)
      .innerJoin(bankAccount, eq(bankAccount.id, transaction.bankAccountId))
      .leftJoin(category, eq(category.id, transaction.categoryId))
      .where(eq(bankAccount.userId, request.userId))
      .orderBy(desc(transaction.bookedOn), asc(transaction.label), asc(transaction.id));
  });

  /** Adds the lines of a bank's CSV export that aren't there yet. All of the file or none of it. */
  app.post(
    "/transactions/import",
    { bodyLimit: MAX_IMPORT_BYTES },
    async (request): Promise<ImportResult> => {
      const { csv } = importSchema.parse(request.body);
      let rows: BankCsvRow[];
      try {
        rows = parseBankCsv(csv);
      } catch (error) {
        throw Object.assign(error as Error, { statusCode: 400 });
      }
      if (rows.length === 0) {
        throw Object.assign(new Error("This file has no transactions."), { statusCode: 400 });
      }
      const { userId } = request;
      const imported = await db.transaction(async (tx) => {
        const rules = await tx.select().from(payeeRule).where(eq(payeeRule.userId, userId));
        const ruleFor = new Map(rules.map((rule) => [rule.payee, rule]));
        const guessFor = guessPayeeKinds(rows);
        const categoryIds = new Map<string, string>();
        const categoryId = async (name: string) => {
          const known = categoryIds.get(name) ?? (await findOrCreateCategory(tx, userId, name));
          categoryIds.set(name, known);
          return known;
        };

        let count = 0;
        for (const name of new Set(rows.map((row) => row.account))) {
          const accountRows = rows.filter((row) => row.account === name);
          const account = await findOrCreateAccount(tx, userId, name);
          const inAccount = eq(transaction.bankAccountId, account.id);
          const [before] = await tx
            .select({ newest: max(transaction.bookedOn) })
            .from(transaction)
            .where(inAccount);

          const values = [];
          for (const row of accountRows) {
            const rule = ruleFor.get(row.payee);
            const guess = guessFor.get(row.payee) ?? { kind: "spending" as const, category: null };
            values.push({
              bankAccountId: account.id,
              bookedOn: row.bookedOn,
              label: row.label,
              payee: row.payee,
              amountMinor: row.amountMinor,
              importKey: row.importKey,
              kind: rule?.kind ?? guess.kind,
              categoryId: rule
                ? rule.categoryId
                : guess.category && (await categoryId(guess.category)),
            });
          }
          let addedMinor = 0;
          for (let start = 0; start < values.length; start += BATCH) {
            const added = await tx
              .insert(transaction)
              .values(values.slice(start, start + BATCH))
              .onConflictDoNothing()
              .returning({ amountMinor: transaction.amountMinor });
            count += added.length;
            for (const { amountMinor } of added) addedMinor += amountMinor;
          }

          // Keep the account's balance equal to the bank's, which the newest line states.
          const newest = accountRows.reduce((a, b) => (b.bookedOn > a.bookedOn ? b : a));
          if (newest.balanceMinor === null) continue;
          let openingBalanceMinor = account.openingBalanceMinor - addedMinor;
          if (!before?.newest || newest.bookedOn >= before.newest) {
            const [all] = await tx
              .select({
                sum: sql`coalesce(sum(${transaction.amountMinor}), 0)`.mapWith(Number),
              })
              .from(transaction)
              .where(inAccount);
            openingBalanceMinor = newest.balanceMinor - (all?.sum ?? 0);
          }
          await tx
            .update(bankAccount)
            .set({ openingBalanceMinor })
            .where(eq(bankAccount.id, account.id));
        }
        return count;
      });

      const dates = rows.map((row) => row.bookedOn).sort();
      return {
        imported,
        alreadyThere: rows.length - imported,
        from: dates[0] ?? "",
        to: dates.at(-1) ?? "",
        accounts: [...new Set(rows.map((row) => row.account))],
      };
    },
  );

  /** Decides how every transaction with this payee counts, including ones imported later. */
  app.put("/transactions/rules", async (request) => {
    const { payee, kind, category: name } = payeeRuleSchema.parse(request.body);
    const { userId } = request;
    return db.transaction(async (tx) => {
      const categoryId =
        kind === "spending" && name ? await findOrCreateCategory(tx, userId, name) : null;
      await tx
        .insert(payeeRule)
        .values({ userId, payee, kind, categoryId })
        .onConflictDoUpdate({
          target: [payeeRule.userId, payeeRule.payee],
          set: { kind, categoryId },
        });
      const own = tx
        .select({ id: bankAccount.id })
        .from(bankAccount)
        .where(eq(bankAccount.userId, userId));
      const { rowCount } = await tx
        .update(transaction)
        .set({ kind, categoryId })
        .where(and(eq(transaction.payee, payee), inArray(transaction.bankAccountId, own)));
      return { updated: rowCount ?? 0 };
    });
  });
}

/** Matches the export's account name to one of the owner's accounts, whatever the case. */
async function findOrCreateAccount(db: Executor, userId: string, name: string) {
  const [existing] = await db
    .select()
    .from(bankAccount)
    .where(and(eq(bankAccount.userId, userId), sql`lower(${bankAccount.name}) = lower(${name})`))
    .orderBy(asc(bankAccount.createdAt))
    .limit(1);
  if (existing) return existing;
  const [created] = await db
    .insert(bankAccount)
    .values({ userId, name, institution: "BoursoBank", type: "checking", currency: "EUR" })
    .returning();
  if (!created) throw new Error("Account could not be created");
  return created;
}
