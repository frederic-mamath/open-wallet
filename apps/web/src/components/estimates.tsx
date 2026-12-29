import {
  type Estimate,
  estimateInputSchema,
  formatMoney,
  suggestedCategories,
} from "@open-wallet/shared";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { PencilIcon, Trash2Icon } from "lucide-react";
import { type FormEvent, useState } from "react";
import { CategoryField, MoneyFields } from "@/components/form-fields";
import { Button } from "@/components/ui/button";
import { deleteEstimate, estimatesQuery, saveEstimate } from "@/lib/api";
import { readMoney } from "@/lib/read-money";

export function Estimates({ usedCategories }: { usedCategories: string[] }) {
  const { data: estimates } = useSuspenseQuery(estimatesQuery);
  const client = useQueryClient();
  const [editingId, setEditingId] = useState<string>();
  const remove = useMutation({
    mutationFn: deleteEstimate,
    onSuccess: () => client.invalidateQueries({ queryKey: estimatesQuery.queryKey }),
  });
  const editing = estimates.find(({ id }) => id === editingId);

  return (
    <div className="mt-12 grid gap-10 border-t pt-8 md:grid-cols-[1fr_18rem]">
      <section aria-labelledby="estimates-title">
        <h2 id="estimates-title" className="text-lg font-semibold">
          Monthly estimates
        </h2>
        <p className="mt-1 text-muted-foreground">
          Your best guess for everyday spending such as groceries and fuel. Leave out anything
          already in your subscriptions.
        </p>
        {remove.error && (
          <p role="alert" className="mt-4 text-sm text-destructive">
            {remove.error.message}
          </p>
        )}
        <ul className="mt-4 divide-y">
          {estimates.map((estimate) => {
            const { id, category, amountMinor, currency } = estimate;
            return (
              <li key={id} className="flex items-center gap-1 py-2">
                <span className="min-w-0 flex-1 truncate">{category}</span>
                <span className="mr-2 tabular-nums">{formatMoney(amountMinor, currency)}</span>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Edit ${category} estimate`}
                  onClick={() => setEditingId(id)}
                >
                  <PencilIcon />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete ${category} estimate`}
                  onClick={() => {
                    if (window.confirm(`Delete the ${category} estimate?`)) remove.mutate(id);
                  }}
                >
                  <Trash2Icon />
                </Button>
              </li>
            );
          })}
        </ul>
      </section>
      <EstimateForm
        key={editing?.id ?? "new"}
        editing={editing}
        suggestions={[...usedCategories, ...suggestedCategories]}
        onClose={() => setEditingId(undefined)}
      />
    </div>
  );
}

interface FormProps {
  editing?: Estimate;
  suggestions: string[];
  onClose: () => void;
}

function EstimateForm({ editing, suggestions, onClose }: FormProps) {
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: async (form: FormData) => {
      const { currency, minor } = readMoney(form.get("amount"), form.get("currency"));
      const result = estimateInputSchema.safeParse({
        category: form.get("category"),
        amountMinor: minor,
        currency,
      });
      if (!result.success) {
        throw new Error(result.error.issues[0]?.message ?? "Check the form and try again.");
      }
      await saveEstimate(result.data);
      await client.invalidateQueries({ queryKey: estimatesQuery.queryKey });
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    mutation.mutate(new FormData(form), {
      onSuccess: () => {
        form.reset();
        onClose();
      },
    });
  }

  return (
    <form className="grid content-start gap-4" onSubmit={submit} aria-labelledby="estimate-form">
      <h2 id="estimate-form" className="text-lg font-semibold">
        {editing ? `Edit ${editing.category} estimate` : "Add an estimate"}
      </h2>
      <CategoryField suggestions={suggestions} value={editing?.category} readOnly={!!editing} />
      <MoneyFields label="Amount per month" value={editing} currencyReadOnly={!!editing} />
      {mutation.error && (
        <p role="alert" className="text-sm text-destructive">
          {mutation.error.message}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" className="flex-1" disabled={mutation.isPending}>
          {editing ? "Save changes" : "Add estimate"}
        </Button>
        {editing && (
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
