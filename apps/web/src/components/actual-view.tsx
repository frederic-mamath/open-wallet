import {
  type Actual,
  averageActual,
  type Budget,
  buildActuals,
  formatMoney,
  listPeriods,
  type Period,
} from "@open-wallet/shared";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { CircleCheckIcon, TriangleAlertIcon } from "lucide-react";
import { BudgetChart } from "@/components/budget-chart";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { transactionsQuery } from "@/lib/api";
import { actualFlow, SAVING_NAME, UNSORTED_NAME } from "@/lib/flows";
import { formatPeriod } from "@/lib/format";

const linkClass = "text-primary underline underline-offset-4";
const periodName = ({ key, months }: Period) =>
  months > 1 ? `${formatPeriod(key)}, monthly average` : formatPeriod(key);

interface Props {
  budgets: Budget[];
  /** A month or year from the address. Falls back to the newest month. */
  period?: string;
}

/** What the bank says really happened, next to what the plan expected. */
export function ActualView({ budgets, period: wanted }: Props) {
  const { data: transactions } = useSuspenseQuery(transactionsQuery);
  const navigate = useNavigate();
  const periods = listPeriods(transactions);
  const period =
    periods.find(({ key }) => key === wanted) ?? periods.find(({ months }) => months === 1);

  if (!period) {
    return (
      <p className="mt-4 text-muted-foreground">
        No bank transactions yet. Import your bank's export on the{" "}
        <Link to="/data" className={linkClass}>
          Data
        </Link>{" "}
        page to see what really came in and went out.
      </p>
    );
  }
  return (
    <>
      <div className="mt-4">
        <NativeSelect
          aria-label="Period"
          value={period.key}
          onChange={(event) =>
            navigate({ to: "/", search: { view: "actual", period: event.target.value } })
          }
        >
          {periods.map((option) => (
            <NativeSelectOption key={option.key} value={option.key}>
              {periodName(option)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      {buildActuals(transactions, period).map((actual) => (
        <ActualSection
          key={actual.currency}
          actual={actual}
          period={period}
          plan={budgets.find(({ currency }) => currency === actual.currency)}
        />
      ))}
    </>
  );
}

interface SectionProps {
  actual: Actual;
  period: Period;
  plan?: Budget;
}

function ActualSection({ actual: whole, period, plan }: SectionProps) {
  const average = whole.months > 1;
  // One month, real or average: every figure below comes from it, so they all add up.
  const actual = averageActual(whole);
  const { currency, incomeTotal, spendingTotal, savingTotal, leftTotal } = actual;
  const money = (minor: number) => formatMoney(minor, currency);
  const short = leftTotal < 0;
  const when = average ? `a month on average in ${period.key}` : `in ${formatPeriod(period.key)}`;

  const planned = new Map(
    plan?.categories.map(({ category, yearlyMinor }) => [category, Math.round(yearlyMinor / 12)]),
  );
  const rows = actual.categories.map(({ category, totalMinor }) => ({
    name: category ?? UNSORTED_NAME,
    actualMinor: totalMinor,
    plannedMinor: category === null ? undefined : planned.get(category),
    note: category === null ? "Not sorted yet" : undefined,
  }));
  if (savingTotal !== 0) {
    const note = "Set aside, not spent";
    rows.unshift({
      name: SAVING_NAME,
      actualMinor: savingTotal,
      plannedMinor: undefined,
      note,
    });
  }
  // What the plan expected but the bank never saw.
  for (const [name, plannedMinor] of planned) {
    if (!rows.some((row) => row.name === name)) {
      rows.push({ name, actualMinor: 0, plannedMinor, note: undefined });
    }
  }
  const unsorted = actual.categories.find(({ category }) => category === null)?.totalMinor ?? 0;

  return (
    <section className="mt-4 mb-12" aria-label={`Actual in ${currency}`}>
      <p className="flex flex-wrap items-center gap-x-2 text-3xl font-semibold tabular-nums">
        {short ? (
          <TriangleAlertIcon className="size-7 shrink-0 text-(--chart-critical)" aria-hidden />
        ) : (
          <CircleCheckIcon className="size-7 shrink-0 text-(--chart-good)" aria-hidden />
        )}
        {money(Math.abs(leftTotal))}
        <span className="text-xl">
          {short ? "short" : "left"} {when}
        </span>
      </p>
      <p className="mt-2 text-muted-foreground">
        {money(incomeTotal)} came in and {money(spendingTotal)} was spent
        {savingTotal > 0 && `, with ${money(savingTotal)} set aside`}.
        {plan &&
          ` Your plan expects ${money(Math.abs(Math.round(plan.leftYearly / 12)))} ${plan.leftYearly < 0 ? "short" : "left"} each month.`}
      </p>
      {unsorted > 0 && (
        <p className="mt-2">
          {money(unsorted)} of spending has no category yet.{" "}
          <Link to="/transactions" className={linkClass}>
            Sort transactions
          </Link>
        </p>
      )}
      <BudgetChart
        flow={actualFlow(actual)}
        unit={average ? "per month" : `in ${formatPeriod(period.key)}`}
      />
      <table className="mt-4 w-full max-w-xl text-left tabular-nums">
        <thead className="text-sm text-muted-foreground">
          <tr className="border-b">
            <th className="py-2 font-normal">Where it went</th>
            <th className="py-2 text-right font-normal">Actual</th>
            <th className="py-2 text-right font-normal">Planned</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map(({ name, actualMinor, plannedMinor, note }) => (
            <tr key={name}>
              <th className="py-2 font-normal break-words">
                {name}
                <span className="block text-sm text-muted-foreground">
                  {note ?? compare(actualMinor, plannedMinor, money)}
                </span>
              </th>
              <td className="py-2 text-right">{money(actualMinor)}</td>
              <td className="py-2 text-right">
                {plannedMinor === undefined ? "–" : money(plannedMinor)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function compare(
  actualMinor: number,
  plannedMinor: number | undefined,
  money: (m: number) => string,
) {
  if (plannedMinor === undefined) return "Not in your plan";
  const over = actualMinor - plannedMinor;
  if (over === 0) return "On plan";
  return over > 0 ? `${money(over)} over plan` : `${money(-over)} under plan`;
}
