import { z } from "zod";
import { currencySchema } from "./accounts";

/** How often something is paid, with the number of payments in a year. */
export const paymentsPerYear = { weekly: 52, monthly: 12, quarterly: 4, yearly: 1 } as const;
export type Frequency = keyof typeof paymentsPerYear;
export const frequencies = Object.keys(paymentsPerYear) as Frequency[];

/** Money that comes in or goes out regularly. */
export const recurringInputSchema = z.object({
  name: z.string().trim().min(1, "Enter a name").max(100),
  /** One payment, in minor units. */
  amountMinor: z.number().int().positive("Enter an amount above zero"),
  currency: currencySchema,
  frequency: z.enum(frequencies),
});
export type RecurringInput = z.infer<typeof recurringInputSchema>;

/** Totals are kept yearly because that is exact. Divide by 12 only for display. */
export function yearlyAmount({ amountMinor, frequency }: RecurringInput): number {
  return amountMinor * paymentsPerYear[frequency];
}

export const incomeInputSchema = recurringInputSchema;
export type IncomeInput = RecurringInput;
export const incomeSchema = incomeInputSchema.extend({ id: z.uuid() });
export type Income = z.infer<typeof incomeSchema>;
