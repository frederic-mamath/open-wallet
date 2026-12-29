import { expect, it } from "vitest";
import { buildBudgets } from "./budget";

const base = { currency: "EUR", frequency: "monthly" } as const;

it("compares income with subscriptions and estimates, per currency", () => {
  const budgets = buildBudgets({
    incomes: [
      { ...base, id: "1", name: "Freelance", amountMinor: 50_000 },
      { ...base, id: "2", name: "Salary", amountMinor: 250_000 },
    ],
    subscriptions: [
      { ...base, id: "3", name: "Rent", category: "Real estate", amountMinor: 90_000 },
      {
        ...base,
        id: "4",
        name: "Meal box",
        category: "Food",
        amountMinor: 1_500,
        frequency: "weekly",
      },
      { ...base, id: "5", name: "Cloud", category: "Other", amountMinor: 1_000, currency: "USD" },
    ],
    estimates: [
      { id: "6", category: "Food", amountMinor: 40_000, currency: "EUR" },
      { id: "7", category: "Health", amountMinor: 2_000, currency: "EUR" },
    ],
  });
  expect(budgets).toMatchObject([
    {
      currency: "EUR",
      incomeYearly: 3_600_000,
      spendingYearly: 1_662_000,
      estimatesYearly: 504_000,
      leftYearly: 1_938_000,
      categories: [
        { category: "Real estate", yearlyMinor: 1_080_000, estimateYearly: 0 },
        {
          category: "Food",
          subscriptionsYearly: 78_000,
          estimateYearly: 480_000,
          yearlyMinor: 558_000,
        },
        { category: "Health", subscriptionsYearly: 0, yearlyMinor: 24_000 },
      ],
    },
    { currency: "USD", incomeYearly: 0, spendingYearly: 12_000, leftYearly: -12_000 },
  ]);
  expect(budgets[0]?.incomes.map((i) => i.name)).toEqual(["Salary", "Freelance"]);
});
