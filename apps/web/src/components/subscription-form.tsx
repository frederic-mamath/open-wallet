import {
  type Frequency,
  frequencies,
  type Subscription,
  subscriptionInputSchema,
  suggestedCategories,
  toAmountInput,
} from "@open-wallet/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { saveSubscription, subscriptionsQuery } from "@/lib/api";
import { readMoney } from "@/lib/read-money";

const frequencyLabels: Record<Frequency, string> = {
  weekly: "Every week",
  monthly: "Every month",
  quarterly: "Every 3 months",
  yearly: "Every year",
};

function readForm(form: FormData) {
  const { currency, minor } = readMoney(form.get("amount"), form.get("currency"));
  const result = subscriptionInputSchema.safeParse({
    name: form.get("name"),
    category: form.get("category"),
    amountMinor: minor,
    currency,
    frequency: form.get("frequency"),
  });
  if (!result.success) {
    throw new Error(result.error.issues[0]?.message ?? "Check the form and try again.");
  }
  return result.data;
}

interface Props {
  /** The subscription being edited, or undefined to add a new one. */
  editing?: Subscription;
  usedCategories: string[];
  onClose: () => void;
}

/** Give this a `key` that changes with `editing`, so the fields start from its values. */
export function SubscriptionForm({ editing, usedCategories, onClose }: Props) {
  const client = useQueryClient();
  const nameRef = useRef<HTMLInputElement>(null);
  const mutation = useMutation({
    mutationFn: async (form: FormData) => saveSubscription(readForm(form), editing?.id),
    onSuccess: () => client.invalidateQueries({ queryKey: subscriptionsQuery.queryKey }),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    mutation.mutate(new FormData(form), {
      onSuccess: () => {
        form.reset();
        nameRef.current?.focus();
        onClose();
      },
    });
  }

  const categories = new Set([...usedCategories, ...suggestedCategories]);

  return (
    <form className="grid content-start gap-4" onSubmit={submit} aria-labelledby="form-title">
      <h2 id="form-title" className="text-lg font-semibold">
        {editing ? `Edit ${editing.name}` : "Add a subscription"}
      </h2>
      <div className="grid gap-2">
        <Label htmlFor="name">Name</Label>
        <Input
          ref={nameRef}
          id="name"
          name="name"
          maxLength={100}
          defaultValue={editing?.name}
          autoFocus={!!editing}
          required
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="category">Category</Label>
        <Input
          id="category"
          name="category"
          list="categories"
          maxLength={50}
          autoComplete="off"
          defaultValue={editing?.category}
          aria-describedby="category-hint"
          required
        />
        <datalist id="categories">
          {[...categories].map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        <p id="category-hint" className="text-sm text-muted-foreground">
          Pick one or type your own.
        </p>
      </div>
      <div className="grid grid-cols-[1fr_5rem] gap-3">
        <div className="grid gap-2">
          <Label htmlFor="amount">Amount</Label>
          <Input
            id="amount"
            name="amount"
            inputMode="decimal"
            autoComplete="off"
            defaultValue={editing && toAmountInput(editing.amountMinor, editing.currency)}
            required
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="currency">Currency</Label>
          <Input
            id="currency"
            name="currency"
            defaultValue={editing?.currency ?? "EUR"}
            maxLength={3}
            required
          />
        </div>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="frequency">Paid</Label>
        <NativeSelect
          id="frequency"
          name="frequency"
          defaultValue={editing?.frequency ?? "monthly"}
          className="w-full"
        >
          {frequencies.map((frequency) => (
            <NativeSelectOption key={frequency} value={frequency}>
              {frequencyLabels[frequency]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      {mutation.error && (
        <p role="alert" className="text-sm text-destructive">
          {mutation.error.message}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" className="flex-1" disabled={mutation.isPending}>
          {editing ? "Save changes" : "Add subscription"}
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
