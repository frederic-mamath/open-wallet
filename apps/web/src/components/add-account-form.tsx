import {
  accountTypes,
  type BankAccount,
  createBankAccountSchema,
  currencySchema,
  parseAmount,
} from "@open-wallet/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { accountsQuery, createAccount } from "@/lib/api";

export const accountTypeLabels: Record<BankAccount["type"], string> = {
  checking: "Checking",
  savings: "Savings",
  credit_card: "Credit card",
  cash: "Cash",
  investment: "Investment",
};

function readForm(form: FormData) {
  const currency = String(form.get("currency")).trim().toUpperCase();
  if (!currencySchema.safeParse(currency).success) {
    throw new Error("Enter a three-letter currency code, such as EUR.");
  }
  const openingBalanceMinor = parseAmount(String(form.get("balance")), currency);
  if (openingBalanceMinor === null) {
    throw new Error("Enter the balance as a plain number, such as 1234.56.");
  }
  return createBankAccountSchema.parse({
    name: form.get("name"),
    institution: String(form.get("institution")).trim() || undefined,
    type: form.get("type"),
    currency,
    openingBalanceMinor,
  });
}

export function AddAccountForm() {
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: async (form: FormData) => createAccount(readForm(form)),
    onSuccess: () => client.invalidateQueries({ queryKey: accountsQuery.queryKey }),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    mutation.mutate(new FormData(form), { onSuccess: () => form.reset() });
  }

  return (
    <form className="grid content-start gap-4" onSubmit={submit} aria-labelledby="add-title">
      <h2 id="add-title" className="text-lg font-semibold">
        Add an account
      </h2>
      <div className="grid gap-2">
        <Label htmlFor="name">Name</Label>
        <Input id="name" name="name" maxLength={100} required />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="institution">Bank (optional)</Label>
        <Input id="institution" name="institution" maxLength={100} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="type">Type</Label>
        <NativeSelect id="type" name="type" className="w-full">
          {accountTypes.map((type) => (
            <NativeSelectOption key={type} value={type}>
              {accountTypeLabels[type]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      <div className="grid grid-cols-[1fr_5rem] gap-3">
        <div className="grid gap-2">
          <Label htmlFor="balance">Opening balance</Label>
          <Input id="balance" name="balance" inputMode="text" defaultValue="0" required />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="currency">Currency</Label>
          <Input id="currency" name="currency" defaultValue="EUR" maxLength={3} required />
        </div>
      </div>
      {mutation.error && (
        <p role="alert" className="text-sm text-destructive">
          {mutation.error.message}
        </p>
      )}
      <Button type="submit" disabled={mutation.isPending}>
        Add account
      </Button>
    </form>
  );
}
