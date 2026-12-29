import { z } from "zod";
import { currencySchema } from "./accounts";
import { categoryNameSchema } from "./categories";

/** A guess at a month of everyday spending in one category, on top of its subscriptions. */
export const estimateInputSchema = z.object({
  category: categoryNameSchema,
  /** One month, in minor units. */
  amountMinor: z.number().int().positive("Enter an amount above zero"),
  currency: currencySchema,
});
export type EstimateInput = z.infer<typeof estimateInputSchema>;

export const estimateSchema = estimateInputSchema.extend({ id: z.uuid() });
export type Estimate = z.infer<typeof estimateSchema>;
