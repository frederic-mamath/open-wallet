import { expect, it } from "vitest";
import { buildBudgets } from "./budget";

const base = { currency: "EUR", frequency: "monthly" } as const;

it("compares income with spending, per currency", () => {
  const budgets = buildBudgets(
    [
      { ...base, id: "1", name: "Freelance", amountMinor: 50_000 },
      { ...base, id: "2", name: "Salary", amountMinor: 250_000 },
    ],
    [
      { ...base, id: "3", name: "Rent", category: "Real estate", amountMinor: 90_000 },
      { ...base, id: "4", name: "Cloud", category: "Other", amountMinor: 1_000, currency: "USD" },
    ],
  );
  expect(budgets).toMatchObject([
    { currency: "EUR", incomeYearly: 3_600_000, spendingYearly: 1_080_000, leftYearly: 2_520_000 },
    { currency: "USD", incomeYearly: 0, spendingYearly: 12_000, leftYearly: -12_000 },
  ]);
  expect(budgets[0]?.incomes.map((i) => i.name)).toEqual(["Salary", "Freelance"]);
});
