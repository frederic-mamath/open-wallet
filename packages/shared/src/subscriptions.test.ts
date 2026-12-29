import { expect, it } from "vitest";
import { type Subscription, summarizeSubscriptions } from "./subscriptions";

const item = (
  name: string,
  category: string,
  amountMinor: number,
  frequency: Subscription["frequency"],
  currency = "EUR",
): Subscription => ({ id: name, name, category, amountMinor, frequency, currency });

it("totals each category and currency over a year, most expensive first", () => {
  const summary = summarizeSubscriptions([
    item("Vegetable box", "Food", 1_500, "weekly"),
    item("Parking", "Car", 9_000, "quarterly"),
    item("Car insurance", "Car", 60_000, "yearly"),
    item("Rent", "Real estate", 90_000, "monthly"),
    item("Cloud", "Entertainment", 1_000, "monthly", "USD"),
  ]);
  expect(
    summary.map((s) => [
      s.currency,
      s.yearlyMinor,
      s.categories.map((c) => [c.category, c.yearlyMinor]),
    ]),
  ).toEqual([
    [
      "EUR",
      1_254_000,
      [
        ["Real estate", 1_080_000],
        ["Car", 96_000],
        ["Food", 78_000],
      ],
    ],
    ["USD", 12_000, [["Entertainment", 12_000]]],
  ]);
  expect(summary[0]?.categories[1]?.subscriptions.map((s) => s.name)).toEqual([
    "Car insurance",
    "Parking",
  ]);
});
