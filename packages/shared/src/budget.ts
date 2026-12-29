import type { Estimate } from "./estimates";
import { type Income, yearlyAmount } from "./recurring";
import type { Subscription } from "./subscriptions";

export interface BudgetCategory {
  category: string;
  subscriptionsYearly: number;
  estimateYearly: number;
  /** Subscriptions and estimate together. */
  yearlyMinor: number;
}

export interface Budget {
  currency: string;
  incomeYearly: number;
  spendingYearly: number;
  /** The part of spending that is only estimated. */
  estimatesYearly: number;
  /** Income minus spending. Negative when more goes out than comes in. */
  leftYearly: number;
  incomes: { id: string; name: string; yearlyMinor: number }[];
  categories: BudgetCategory[];
}

interface BudgetInput {
  incomes: Income[];
  subscriptions?: Subscription[];
  estimates?: Estimate[];
}

const byCost = (a: { yearlyMinor: number }, b: { yearlyMinor: number }) =>
  b.yearlyMinor - a.yearlyMinor;
const total = (amounts: number[]) => amounts.reduce((sum, amount) => sum + amount, 0);

/** One budget per currency, since amounts in different currencies can't be compared. */
export function buildBudgets({
  incomes,
  subscriptions = [],
  estimates = [],
}: BudgetInput): Budget[] {
  const all = [...incomes, ...subscriptions, ...estimates];
  const currencies = [...new Set(all.map(({ currency }) => currency))].sort();
  return currencies.map((currency) => {
    const inCurrency = (item: { currency: string }) => item.currency === currency;

    const sources = incomes
      .filter(inCurrency)
      .map((income) => ({ id: income.id, name: income.name, yearlyMinor: yearlyAmount(income) }))
      .sort(byCost);

    const costs = [
      ...subscriptions.filter(inCurrency).map((subscription) => ({
        category: subscription.category,
        subscriptionsYearly: yearlyAmount(subscription),
        estimateYearly: 0,
      })),
      ...estimates.filter(inCurrency).map((estimate) => ({
        category: estimate.category,
        subscriptionsYearly: 0,
        estimateYearly: estimate.amountMinor * 12,
      })),
    ];
    const categories = new Map<string, BudgetCategory>();
    for (const { category, subscriptionsYearly, estimateYearly } of costs) {
      const group = categories.get(category) ?? {
        category,
        subscriptionsYearly: 0,
        estimateYearly: 0,
        yearlyMinor: 0,
      };
      group.subscriptionsYearly += subscriptionsYearly;
      group.estimateYearly += estimateYearly;
      group.yearlyMinor += subscriptionsYearly + estimateYearly;
      categories.set(category, group);
    }

    const incomeYearly = total(sources.map((source) => source.yearlyMinor));
    const spendingYearly = total([...categories.values()].map((group) => group.yearlyMinor));
    return {
      currency,
      incomeYearly,
      spendingYearly,
      estimatesYearly: total(costs.map((cost) => cost.estimateYearly)),
      leftYearly: incomeYearly - spendingYearly,
      incomes: sources,
      categories: [...categories.values()].sort(byCost),
    };
  });
}
