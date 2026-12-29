import { type Income, yearlyAmount } from "./recurring";
import { type CategorySummary, type Subscription, summarizeSubscriptions } from "./subscriptions";

export interface Budget {
  currency: string;
  incomeYearly: number;
  spendingYearly: number;
  /** Income minus spending. Negative when more goes out than comes in. */
  leftYearly: number;
  incomes: { id: string; name: string; yearlyMinor: number }[];
  categories: CategorySummary[];
}

/** One budget per currency, since amounts in different currencies can't be compared. */
export function buildBudgets(incomes: Income[], subscriptions: Subscription[]): Budget[] {
  const spending = new Map(summarizeSubscriptions(subscriptions).map((s) => [s.currency, s]));
  const currencies = new Set([...incomes.map((i) => i.currency), ...spending.keys()]);
  return [...currencies].sort().map((currency) => {
    const sources = incomes
      .filter((income) => income.currency === currency)
      .map((income) => ({ id: income.id, name: income.name, yearlyMinor: yearlyAmount(income) }))
      .sort((a, b) => b.yearlyMinor - a.yearlyMinor);
    const incomeYearly = sources.reduce((sum, source) => sum + source.yearlyMinor, 0);
    const spendingYearly = spending.get(currency)?.yearlyMinor ?? 0;
    return {
      currency,
      incomeYearly,
      spendingYearly,
      leftYearly: incomeYearly - spendingYearly,
      incomes: sources,
      categories: spending.get(currency)?.categories ?? [],
    };
  });
}
