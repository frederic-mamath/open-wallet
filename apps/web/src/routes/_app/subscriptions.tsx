import {
  type CurrencySummary,
  formatMoney,
  type Subscription,
  subscriptionInputSchema,
  suggestedCategories,
  summarizeSubscriptions,
} from "@open-wallet/shared";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { RecurringForm } from "@/components/recurring-form";
import { RecurringList } from "@/components/recurring-list";
import { deleteSubscription, queryClient, saveSubscription, subscriptionsQuery } from "@/lib/api";
import { formatMonthly } from "@/lib/format";

export const Route = createFileRoute("/_app/subscriptions")({
  loader: () => queryClient.ensureQueryData(subscriptionsQuery),
  component: SubscriptionsPage,
});

function SubscriptionsPage() {
  const { data: subscriptions } = useSuspenseQuery(subscriptionsQuery);
  const client = useQueryClient();
  const [editingId, setEditingId] = useState<string>();
  const refresh = () => client.invalidateQueries({ queryKey: subscriptionsQuery.queryKey });
  const remove = useMutation({ mutationFn: deleteSubscription, onSuccess: refresh });
  const editing = subscriptions.find(({ id }) => id === editingId);

  return (
    <div className="grid gap-10 md:grid-cols-[1fr_18rem]">
      <section aria-labelledby="subscriptions-title">
        <h1 id="subscriptions-title" className="text-2xl font-semibold tracking-tight">
          Subscriptions
        </h1>
        {remove.error && (
          <p role="alert" className="mt-4 text-sm text-destructive">
            {remove.error.message}
          </p>
        )}
        {subscriptions.length === 0 ? (
          <p className="mt-4 text-muted-foreground">
            No subscriptions yet. Add rent, insurance or anything else you pay regularly to see what
            it costs each month.
          </p>
        ) : (
          summarizeSubscriptions(subscriptions).map((summary) => (
            <CurrencySection
              key={summary.currency}
              summary={summary}
              onEdit={({ id }) => setEditingId(id)}
              onRemove={({ id }) => remove.mutate(id)}
            />
          ))
        )}
      </section>
      <RecurringForm
        key={editing?.id ?? "new"}
        noun="subscription"
        schema={subscriptionInputSchema}
        editing={editing}
        categories={[...subscriptions.map(({ category }) => category), ...suggestedCategories]}
        onSave={async (input, id) => {
          await saveSubscription(input, id);
          await refresh();
        }}
        onClose={() => setEditingId(undefined)}
      />
    </div>
  );
}

interface SectionProps {
  summary: CurrencySummary;
  onEdit: (subscription: Subscription) => void;
  onRemove: (subscription: Subscription) => void;
}

function CurrencySection({ summary, onEdit, onRemove }: SectionProps) {
  const { currency, yearlyMinor, categories } = summary;
  return (
    <div className="mt-4 mb-10">
      <p>
        <span className="text-3xl font-semibold tabular-nums">
          {formatMonthly(yearlyMinor, currency)}
        </span>{" "}
        <span className="text-muted-foreground">
          per month, {formatMoney(yearlyMinor, currency)} per year
        </span>
      </p>
      {categories.map((group) => (
        <section key={group.category} className="mt-8" aria-label={group.category}>
          <div className="flex items-baseline justify-between gap-4 border-b pb-2">
            <h2 className="truncate font-semibold">{group.category}</h2>
            <p className="shrink-0 font-medium tabular-nums">
              {formatMonthly(group.yearlyMinor, currency)}{" "}
              <span className="text-sm font-normal text-muted-foreground">per month</span>
            </p>
          </div>
          <RecurringList items={group.subscriptions} onEdit={onEdit} onRemove={onRemove} />
        </section>
      ))}
    </div>
  );
}
