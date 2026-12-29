import { z } from "zod";
import { currencySchema } from "./accounts";

/** How often a subscription is paid, with the number of payments in a year. */
export const paymentsPerYear = { weekly: 52, monthly: 12, quarterly: 4, yearly: 1 } as const;
export type Frequency = keyof typeof paymentsPerYear;
export const frequencies = Object.keys(paymentsPerYear) as Frequency[];

/** Offered as suggestions. Any other name can be typed in. */
export const suggestedCategories = [
  "Real estate",
  "Car",
  "Food",
  "Utilities",
  "Insurance",
  "Phone and internet",
  "Entertainment",
  "Health",
];

export const subscriptionInputSchema = z.object({
  name: z.string().trim().min(1, "Enter a name").max(100),
  category: z.string().trim().min(1, "Enter a category").max(50),
  /** Price of one payment, in minor units. */
  amountMinor: z.number().int().positive("Enter an amount above zero"),
  currency: currencySchema,
  frequency: z.enum(frequencies),
});
export type SubscriptionInput = z.infer<typeof subscriptionInputSchema>;

export const subscriptionSchema = subscriptionInputSchema.extend({ id: z.uuid() });
export type Subscription = z.infer<typeof subscriptionSchema>;

export interface CategorySummary {
  category: string;
  yearlyMinor: number;
  subscriptions: Subscription[];
}
export interface CurrencySummary {
  currency: string;
  yearlyMinor: number;
  categories: CategorySummary[];
}

const byCost = (a: { yearlyMinor: number }, b: { yearlyMinor: number }) =>
  b.yearlyMinor - a.yearlyMinor;

/**
 * Groups by currency, then category, most expensive first. Totals are yearly
 * because that is exact; divide by 12 only for display.
 */
export function summarizeSubscriptions(subscriptions: Subscription[]): CurrencySummary[] {
  const currencies = new Map<string, Map<string, CategorySummary>>();
  for (const subscription of subscriptions) {
    const { currency, category } = subscription;
    const categories = currencies.get(currency) ?? new Map<string, CategorySummary>();
    currencies.set(currency, categories);
    const group = categories.get(category) ?? { category, yearlyMinor: 0, subscriptions: [] };
    categories.set(category, group);
    group.yearlyMinor += yearlyCost(subscription);
    group.subscriptions.push(subscription);
  }
  return [...currencies]
    .map(([currency, groups]) => {
      const categories = [...groups.values()].sort(byCost);
      for (const group of categories) {
        group.subscriptions.sort((a, b) => yearlyCost(b) - yearlyCost(a));
      }
      const yearlyMinor = categories.reduce((sum, group) => sum + group.yearlyMinor, 0);
      return { currency, yearlyMinor, categories };
    })
    .sort((a, b) => a.currency.localeCompare(b.currency));
}

function yearlyCost({ amountMinor, frequency }: Subscription): number {
  return amountMinor * paymentsPerYear[frequency];
}
