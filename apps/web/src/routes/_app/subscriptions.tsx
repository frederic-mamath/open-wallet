import {
  type CurrencySummary,
  type Frequency,
  formatMoney,
  type Subscription,
  summarizeSubscriptions,
} from "@open-wallet/shared";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { PencilIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { SubscriptionForm } from "@/components/subscription-form";
import { Button } from "@/components/ui/button";
import { deleteSubscription, queryClient, subscriptionsQuery } from "@/lib/api";

export const Route = createFileRoute("/_app/subscriptions")({
  loader: () => queryClient.ensureQueryData(subscriptionsQuery),
  component: SubscriptionsPage,
});

const perPeriod: Record<Frequency, string> = {
  weekly: "per week",
  monthly: "per month",
  quarterly: "every 3 months",
  yearly: "per year",
};

const monthly = (yearlyMinor: number, currency: string) =>
  formatMoney(Math.round(yearlyMinor / 12), currency);

function SubscriptionsPage() {
  const { data: subscriptions } = useSuspenseQuery(subscriptionsQuery);
  const client = useQueryClient();
  const [editingId, setEditingId] = useState<string>();
  const remove = useMutation({
    mutationFn: deleteSubscription,
    onSuccess: () => client.invalidateQueries({ queryKey: subscriptionsQuery.queryKey }),
  });

  function confirmRemove(subscription: Subscription) {
    if (window.confirm(`Delete ${subscription.name}? This can't be undone.`)) {
      remove.mutate(subscription.id);
    }
  }

  const editing = subscriptions.find(({ id }) => id === editingId);

  return (
    <>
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
              onRemove={confirmRemove}
            />
          ))
        )}
      </section>
      <SubscriptionForm
        key={editing?.id ?? "new"}
        editing={editing}
        usedCategories={subscriptions.map(({ category }) => category)}
        onClose={() => setEditingId(undefined)}
      />
    </>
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
          {monthly(yearlyMinor, currency)}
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
              {monthly(group.yearlyMinor, currency)}{" "}
              <span className="text-sm font-normal text-muted-foreground">per month</span>
            </p>
          </div>
          <ul className="divide-y">
            {group.subscriptions.map((subscription) => (
              <li key={subscription.id} className="flex items-center gap-1 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate">{subscription.name}</p>
                  <p className="text-sm text-muted-foreground tabular-nums">
                    {formatMoney(subscription.amountMinor, currency)}{" "}
                    {perPeriod[subscription.frequency]}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Edit ${subscription.name}`}
                  onClick={() => onEdit(subscription)}
                >
                  <PencilIcon />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete ${subscription.name}`}
                  onClick={() => onRemove(subscription)}
                >
                  <Trash2Icon />
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
