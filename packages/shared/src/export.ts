import { z } from "zod";
import { createBankAccountSchema } from "./accounts";
import { categoryNameSchema } from "./categories";
import { estimateInputSchema } from "./estimates";
import { incomeInputSchema } from "./recurring";
import { subscriptionInputSchema } from "./subscriptions";
import { payeeRuleSchema, transactionKinds } from "./transactions";

const exportedTransactionSchema = z.object({
  /** Position of its account in `accounts`. */
  account: z.number().int().nonnegative(),
  bookedOn: z.iso.date(),
  label: z.string(),
  payee: z.string(),
  amountMinor: z.number().int(),
  kind: z.enum(transactionKinds),
  category: categoryNameSchema.nullable(),
  importKey: z.string().nullable(),
});

/** The JSON file used to export and import everything the owner has entered. */
export const exportFileSchema = z.object({
  app: z.literal("open-wallet"),
  version: z.literal(1),
  accounts: z.array(createBankAccountSchema),
  incomes: z.array(incomeInputSchema),
  subscriptions: z.array(subscriptionInputSchema),
  /** Missing from files exported before estimates existed. */
  estimates: z.array(estimateInputSchema).default([]),
  /** These two are missing from files exported before bank imports existed. */
  transactions: z.array(exportedTransactionSchema).default([]),
  payeeRules: z.array(payeeRuleSchema).default([]),
});
export type ExportFile = z.infer<typeof exportFileSchema>;
