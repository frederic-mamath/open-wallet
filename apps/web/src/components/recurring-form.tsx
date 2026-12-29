import {
  type Frequency,
  frequencies,
  type RecurringInput,
  toAmountInput,
} from "@open-wallet/shared";
import { useMutation } from "@tanstack/react-query";
import { type FormEvent, useRef } from "react";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { readMoney } from "@/lib/read-money";

const frequencyLabels: Record<Frequency, string> = {
  weekly: "Every week",
  monthly: "Every month",
  quarterly: "Every 3 months",
  yearly: "Every year",
};

type Item = RecurringInput & { id: string; category?: string };

interface Props<Input extends RecurringInput> {
  /** What one item is called, such as "subscription". */
  noun: string;
  schema: z.ZodType<Input>;
  /** The item being edited, or undefined to add a new one. */
  editing?: Item;
  /** Category suggestions. Leave out for items that have no category. */
  categories?: string[];
  onSave: (input: Input, id?: string) => Promise<unknown>;
  onClose: () => void;
}

/** Give this a `key` that changes with `editing`, so the fields start from its values. */
export function RecurringForm<Input extends RecurringInput>(props: Props<Input>) {
  const { noun, schema, editing, categories, onSave, onClose } = props;
  const nameRef = useRef<HTMLInputElement>(null);
  const mutation = useMutation({
    mutationFn: async (form: FormData) => {
      const { currency, minor } = readMoney(form.get("amount"), form.get("currency"));
      const fields = { ...Object.fromEntries(form), currency, amountMinor: minor };
      const result = schema.safeParse(fields);
      if (!result.success) {
        throw new Error(result.error.issues[0]?.message ?? "Check the form and try again.");
      }
      await onSave(result.data, editing?.id);
    },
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

  return (
    <form className="grid content-start gap-4" onSubmit={submit} aria-labelledby="form-title">
      <h2 id="form-title" className="text-lg font-semibold">
        {editing ? `Edit ${editing.name}` : `Add ${/^[aeiou]/.test(noun) ? "an" : "a"} ${noun}`}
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
      {categories && (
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
            {[...new Set(categories)].map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          <p id="category-hint" className="text-sm text-muted-foreground">
            Pick one or type your own.
          </p>
        </div>
      )}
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
          {editing ? "Save changes" : `Add ${noun}`}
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
