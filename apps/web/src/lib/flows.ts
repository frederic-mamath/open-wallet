import type { Actual, Budget } from "@open-wallet/shared";

/** What the chart draws. Every amount is for one month, in minor units. */
export interface Flow {
  currency: string;
  sources: { name: string; minor: number }[];
  uses: { name: string; minor: number; role: "spending" | "saving" }[];
  /** Positive is left over, negative is a shortfall. */
  left: number;
}

export const SAVING_NAME = "Savings and investing";
export const UNSORTED_NAME = "Uncategorised";
const MAX_SOURCES = 5;

export function planFlow({ currency, incomes, categories, leftYearly }: Budget): Flow {
  const monthly = (yearlyMinor: number) => Math.round(yearlyMinor / 12);
  return {
    currency,
    sources: incomes.map(({ name, yearlyMinor }) => ({ name, minor: monthly(yearlyMinor) })),
    uses: categories.map(({ category, yearlyMinor }) => ({
      name: category,
      minor: monthly(yearlyMinor),
      role: "spending",
    })),
    left: monthly(leftYearly),
  };
}

/** Takes one month, or an average month from averageActual, so the parts add up to the totals. */
export function actualFlow(actual: Actual): Flow {
  const { currency, incomes, categories, savingTotal, leftTotal } = actual;
  const sources = incomes
    .slice(0, MAX_SOURCES)
    .map(({ name, totalMinor }) => ({ name, minor: totalMinor }));
  // Small refunds and the like would otherwise crowd out the real income.
  const rest = incomes.slice(MAX_SOURCES).reduce((sum, { totalMinor }) => sum + totalMinor, 0);
  if (rest > 0) sources.push({ name: "Other income", minor: rest });
  if (savingTotal < 0) sources.push({ name: "From savings", minor: -savingTotal });

  const uses: Flow["uses"] = categories.map(({ category, totalMinor }) => ({
    name: category ?? UNSORTED_NAME,
    minor: totalMinor,
    role: "spending",
  }));
  if (savingTotal > 0) uses.unshift({ name: SAVING_NAME, minor: savingTotal, role: "saving" });
  return { currency, sources, uses, left: leftTotal };
}
