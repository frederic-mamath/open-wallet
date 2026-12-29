import { type Budget, type BudgetCategory, buildBudgets } from "@open-wallet/shared";
import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CircleCheckIcon, TriangleAlertIcon } from "lucide-react";
import { BudgetChart } from "@/components/budget-chart";
import { Estimates } from "@/components/estimates";
import { estimatesQuery, incomesQuery, queryClient, subscriptionsQuery } from "@/lib/api";
import { formatMonthly } from "@/lib/format";

export const Route = createFileRoute("/_app/")({
  loader: () =>
    Promise.all([
      queryClient.ensureQueryData(incomesQuery),
      queryClient.ensureQueryData(subscriptionsQuery),
      queryClient.ensureQueryData(estimatesQuery),
    ]),
  component: BudgetPage,
});

function BudgetPage() {
  const { data: incomes } = useSuspenseQuery(incomesQuery);
  const { data: subscriptions } = useSuspenseQuery(subscriptionsQuery);
  const { data: estimates } = useSuspenseQuery(estimatesQuery);
  const budgets = buildBudgets({ incomes, subscriptions, estimates });

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Budget</h1>
      {budgets.length === 0 && (
        <p className="mt-4 text-muted-foreground">
          Add your <PageLink to="/income">income</PageLink> and{" "}
          <PageLink to="/subscriptions">subscriptions</PageLink> to see where your money goes.
        </p>
      )}
      {budgets.map((budget) => (
        <BudgetSection key={budget.currency} budget={budget} />
      ))}
      <Estimates usedCategories={subscriptions.map(({ category }) => category)} />
    </>
  );
}

function PageLink({ to, children }: { to: "/income" | "/subscriptions"; children: string }) {
  return (
    <Link to={to} className="text-primary underline underline-offset-4">
      {children}
    </Link>
  );
}

function BudgetSection({ budget }: { budget: Budget }) {
  const { currency, incomeYearly, spendingYearly, estimatesYearly, leftYearly, categories } =
    budget;
  const share = (yearlyMinor: number) => {
    if (incomeYearly <= 0) return "–";
    const percent = Math.round((yearlyMinor / incomeYearly) * 100);
    return percent === 0 && yearlyMinor > 0 ? "<1%" : `${percent}%`;
  };
  const short = leftYearly < 0;

  return (
    <section className="mt-4 mb-12" aria-label={`Budget in ${currency}`}>
      <p className="flex items-center gap-2 text-3xl font-semibold tabular-nums">
        {short ? (
          <TriangleAlertIcon className="size-7 shrink-0 text-(--chart-critical)" aria-hidden />
        ) : (
          <CircleCheckIcon className="size-7 shrink-0 text-(--chart-good)" aria-hidden />
        )}
        {formatMonthly(Math.abs(leftYearly), currency)}
        <span className="text-xl">{short ? "short each month" : "left each month"}</span>
      </p>
      <p className="mt-2 text-muted-foreground">
        {incomeYearly > 0
          ? `Spending takes ${share(spendingYearly)} of your income. `
          : "No income added yet. "}
        {estimatesYearly > 0
          ? `Includes ${formatMonthly(estimatesYearly, currency)} of estimates.`
          : "Add estimates below to count everyday spending."}
      </p>
      <BudgetChart budget={budget} />
      {categories.length > 0 && (
        <table className="mt-4 w-full max-w-xl text-left tabular-nums">
          <thead className="text-sm text-muted-foreground">
            <tr className="border-b">
              <th className="py-2 font-normal">Where it goes</th>
              <th className="py-2 text-right font-normal">Per month</th>
              <th className="py-2 text-right font-normal">Of income</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {categories.map(({ category, yearlyMinor, ...parts }) => (
              <tr key={category}>
                <th className="py-2 font-normal break-words">
                  {category}
                  <span className="block text-sm text-muted-foreground">
                    {describeParts(parts, currency)}
                  </span>
                </th>
                <td className="py-2 text-right">{formatMonthly(yearlyMinor, currency)}</td>
                <td className="py-2 text-right">{share(yearlyMinor)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

/** Says how much of a category is real and how much is a guess. */
function describeParts(
  { subscriptionsYearly, estimateYearly }: Omit<BudgetCategory, "category" | "yearlyMinor">,
  currency: string,
) {
  if (estimateYearly === 0) return "Subscriptions";
  if (subscriptionsYearly === 0) return "Estimate";
  return `${formatMonthly(subscriptionsYearly, currency)} subscriptions, ${formatMonthly(estimateYearly, currency)} estimate`;
}
