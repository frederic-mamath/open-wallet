import type { Transaction } from "./transactions";

/** A month ("2026-11") or a whole year ("2026") that has transactions. */
export interface Period {
  key: string;
  /** How many months of transactions it holds, for a monthly average. */
  months: number;
}

/** What really happened in a period, from bank transactions. Totals cover the whole period. */
export interface Actual {
  currency: string;
  months: number;
  incomeTotal: number;
  spendingTotal: number;
  /** Money set aside. Negative when more was taken out of savings than put in. */
  savingTotal: number;
  /** Income minus spending and saving. Negative when more went out than came in. */
  leftTotal: number;
  incomes: { name: string; totalMinor: number }[];
  /** A null category is spending nobody has sorted yet. */
  categories: { category: string | null; totalMinor: number }[];
}

type Counted = Pick<
  Transaction,
  "bookedOn" | "payee" | "amountMinor" | "currency" | "kind" | "category"
>;

/** Newest first. A year is offered once it has more than one month. */
export function listPeriods(transactions: { bookedOn: string }[]): Period[] {
  const months = [...new Set(transactions.map(({ bookedOn }) => bookedOn.slice(0, 7)))];
  months.sort().reverse();
  const years = [...new Set(months.map((month) => month.slice(0, 4)))];
  return years.flatMap((year) => {
    const inYear = months.filter((month) => month.startsWith(year));
    const each = inYear.map((key) => ({ key, months: 1 }));
    return inYear.length > 1 ? [{ key: year, months: inYear.length }, ...each] : each;
  });
}

const byTotal = (a: { totalMinor: number }, b: { totalMinor: number }) =>
  b.totalMinor - a.totalMinor;

function sumBy<Key>(rows: Counted[], key: (row: Counted) => Key, sign: 1 | -1) {
  const totals = new Map<Key, number>();
  for (const row of rows) {
    totals.set(key(row), (totals.get(key(row)) ?? 0) + sign * row.amountMinor);
  }
  return totals;
}
const total = (amounts: Iterable<number>) => [...amounts].reduce((sum, amount) => sum + amount, 0);

/** One per currency, like budgets. Transfers between own accounts are not counted. */
export function buildActuals(transactions: Counted[], period: Period): Actual[] {
  const inPeriod = transactions.filter(({ bookedOn }) => bookedOn.startsWith(period.key));
  const currencies = [...new Set(inPeriod.map(({ currency }) => currency))].sort();
  return currencies.map((currency) => {
    const of = (kind: Counted["kind"]) =>
      inPeriod.filter((row) => row.currency === currency && row.kind === kind);
    const incomes = sumBy(of("income"), (row) => row.payee, 1);
    // A refund counted as spending lowers its category.
    const categories = sumBy(of("spending"), (row) => row.category, -1);
    const incomeTotal = total(incomes.values());
    const spendingTotal = total(categories.values());
    const savingTotal = -total(of("saving").map((row) => row.amountMinor));
    return {
      currency,
      months: period.months,
      incomeTotal,
      spendingTotal,
      savingTotal,
      leftTotal: incomeTotal - spendingTotal - savingTotal,
      incomes: [...incomes].map(([name, totalMinor]) => ({ name, totalMinor })).sort(byTotal),
      categories: [...categories]
        .map(([category, totalMinor]) => ({ category, totalMinor }))
        .sort(byTotal),
    };
  });
}

/**
 * Divides amounts and rounds them so they still add up to the rounded total. Rounding each one
 * separately can leave the parts a cent or two away from the total shown beside them.
 */
function shareOut(amounts: number[], divisor: number): number[] {
  const exact = amounts.map((amount) => amount / divisor);
  const parts = exact.map(Math.floor);
  const missing = Math.round(total(exact)) - total(parts);
  // The amounts that lost the most by rounding down get the missing cents.
  const byLoss = exact.map((value, index) => ({ index, loss: value - Math.floor(value) }));
  byLoss.sort((a, b) => b.loss - a.loss);
  for (const { index } of byLoss.slice(0, missing)) parts[index] = (parts[index] ?? 0) + 1;
  return parts;
}

/**
 * The same period as one average month. Every part adds up to its total, and what is left is
 * exactly income minus spending and saving, so no two figures on screen disagree by a cent.
 */
export function averageActual(actual: Actual): Actual {
  const { months } = actual;
  if (months <= 1) return actual;
  const spread = <Item extends { totalMinor: number }>(items: Item[]): Item[] => {
    const parts = shareOut(
      items.map(({ totalMinor }) => totalMinor),
      months,
    );
    return items.map((item, index) => ({ ...item, totalMinor: parts[index] ?? 0 }));
  };
  const incomes = spread(actual.incomes);
  const categories = spread(actual.categories);
  const incomeTotal = total(incomes.map(({ totalMinor }) => totalMinor));
  const spendingTotal = total(categories.map(({ totalMinor }) => totalMinor));
  const savingTotal = Math.round(actual.savingTotal / months);
  return {
    ...actual,
    months: 1,
    incomeTotal,
    spendingTotal,
    savingTotal,
    leftTotal: incomeTotal - spendingTotal - savingTotal,
    incomes,
    categories,
  };
}
