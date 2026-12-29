import { buildBudgets, incomeInputSchema } from "@open-wallet/shared";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { RecurringForm } from "@/components/recurring-form";
import { RecurringList } from "@/components/recurring-list";
import { deleteIncome, incomesQuery, queryClient, saveIncome } from "@/lib/api";
import { formatMonthly } from "@/lib/format";

export const Route = createFileRoute("/_app/income")({
  loader: () => queryClient.ensureQueryData(incomesQuery),
  component: IncomePage,
});

function IncomePage() {
  const { data: incomes } = useSuspenseQuery(incomesQuery);
  const client = useQueryClient();
  const [editingId, setEditingId] = useState<string>();
  const refresh = () => client.invalidateQueries({ queryKey: incomesQuery.queryKey });
  const remove = useMutation({ mutationFn: deleteIncome, onSuccess: refresh });
  const editing = incomes.find(({ id }) => id === editingId);

  return (
    <div className="grid gap-10 md:grid-cols-[1fr_18rem]">
      <section aria-labelledby="income-title">
        <h1 id="income-title" className="text-2xl font-semibold tracking-tight">
          Income
        </h1>
        {remove.error && (
          <p role="alert" className="mt-4 text-sm text-destructive">
            {remove.error.message}
          </p>
        )}
        {incomes.length === 0 ? (
          <p className="mt-4 text-muted-foreground">
            No income yet. Add your salary or anything else you receive regularly.
          </p>
        ) : (
          <>
            {buildBudgets({ incomes }).map(({ currency, incomeYearly }) => (
              <p key={currency} className="mt-4">
                <span className="text-3xl font-semibold tabular-nums">
                  {formatMonthly(incomeYearly, currency)}
                </span>{" "}
                <span className="text-muted-foreground">per month</span>
              </p>
            ))}
            <div className="mt-6 border-t">
              <RecurringList
                items={incomes}
                onEdit={({ id }) => setEditingId(id)}
                onRemove={({ id }) => remove.mutate(id)}
              />
            </div>
          </>
        )}
      </section>
      <RecurringForm
        key={editing?.id ?? "new"}
        noun="income"
        schema={incomeInputSchema}
        editing={editing}
        onSave={async (input, id) => {
          await saveIncome(input, id);
          await refresh();
        }}
        onClose={() => setEditingId(undefined)}
      />
    </div>
  );
}
