import { z } from "zod";

export const accountTypes = ["checking", "savings", "credit_card", "cash", "investment"] as const;

export const currencySchema = z
  .string()
  .refine((c) => Intl.supportedValuesOf("currency").includes(c), "Unknown currency");

export const createBankAccountSchema = z.object({
  name: z.string().trim().min(1, "Enter a name").max(100),
  institution: z.string().trim().max(100).optional(),
  type: z.enum(accountTypes),
  currency: currencySchema,
  /** Balance before the first recorded transaction, in minor units. */
  openingBalanceMinor: z.number().int(),
});
export type CreateBankAccount = z.infer<typeof createBankAccountSchema>;

export const bankAccountSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  institution: z.string().nullable(),
  type: z.enum(accountTypes),
  currency: z.string(),
  balanceMinor: z.number().int(),
});
export type BankAccount = z.infer<typeof bankAccountSchema>;
