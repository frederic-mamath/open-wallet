import { z } from "zod";
import { createBankAccountSchema } from "./accounts";
import { estimateInputSchema } from "./estimates";
import { incomeInputSchema } from "./recurring";
import { subscriptionInputSchema } from "./subscriptions";

/** The JSON file used to export and import everything the owner has entered. */
export const exportFileSchema = z.object({
  app: z.literal("open-wallet"),
  version: z.literal(1),
  accounts: z.array(createBankAccountSchema),
  incomes: z.array(incomeInputSchema),
  subscriptions: z.array(subscriptionInputSchema),
  /** Missing from files exported before estimates existed. */
  estimates: z.array(estimateInputSchema).default([]),
});
export type ExportFile = z.infer<typeof exportFileSchema>;
