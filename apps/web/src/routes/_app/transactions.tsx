import {
  formatMoney,
  kindLabels,
  listPeriods,
  payeeRuleSchema,
  suggestedCategories,
  type Transaction,
  type TransactionKind,
  transactionKinds,
} from "@open-wallet/shared";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { queryClient, savePayeeRule, subscriptionsQuery, transactionsQuery } from "@/lib/api";
import { formatDay, formatPeriod } from "@/lib/format";

export const Route = createFileRoute("/_app/transactions")({
  loader: () =>
    Promise.all([
      queryClient.ensureQueryData(transactionsQuery),
      queryClient.ensureQueryData(subscriptionsQuery),
    ]),
  component: TransactionsPage,
});

interface PayeeGroup {
  payee: string;
  currency: string;
  totalMinor: number;
  rows: Transaction[];
  /** Undefined when its transactions are counted in different ways. */
  kind?: TransactionKind;
  category: string | null;
  needsCategory: boolean;
}

/** Rules apply to a payee, so that is how transactions are sorted. */
function groupByPayee(transactions: Transaction[]): PayeeGroup[] {
  const groups = new Map<string, Transaction[]>();
  for (const row of transactions) {
    const key = `${row.currency} ${row.payee}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return [...groups.values()]
    .map((rows) => {
      const [first] = rows as [Transaction, ...Transaction[]];
      const same = rows.every((row) => row.kind === first.kind && row.category === first.category);
      return {
        payee: first.payee,
        currency: first.currency,
        totalMinor: rows.reduce((sum, row) => sum + row.amountMinor, 0),
        rows,
        kind: same ? first.kind : undefined,
        category: same ? first.category : null,
        needsCategory: !same || rows.some((row) => row.kind === "spending" && !row.category),
      };
    })
    .sort(
      (a, b) =>
        Number(b.needsCategory) - Number(a.needsCategory) ||
        Math.abs(b.totalMinor) - Math.abs(a.totalMinor),
    );
}

function TransactionsPage() {
  const { data: transactions } = useSuspenseQuery(transactionsQuery);
  const { data: subscriptions } = useSuspenseQuery(subscriptionsQuery);
  const [period, setPeriod] = useState("");
  const shown = transactions.filter(({ bookedOn }) => bookedOn.startsWith(period));
  const groups = groupByPayee(shown);
  const waiting = groups.filter(({ needsCategory }) => needsCategory).length;
  const categories = new Set([
    ...transactions.flatMap(({ category }) => category ?? []),
    ...subscriptions.map(({ category }) => category),
    ...suggestedCategories,
  ]);

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Transactions</h1>
      {transactions.length === 0 ? (
        <p className="mt-4 text-muted-foreground">
          No transactions yet. Import your bank's export on the{" "}
          <Link to="/data" className="text-primary underline underline-offset-4">
            Data
          </Link>{" "}
          page.
        </p>
      ) : (
        <>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            Say how each payee counts. Your choice applies to all of its transactions, including
            ones you import later. Transfers between your own accounts are left out of the budget.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
            <NativeSelect
              aria-label="Period"
              value={period}
              onChange={(event) => setPeriod(event.target.value)}
            >
              <NativeSelectOption value="">All transactions</NativeSelectOption>
              {listPeriods(transactions).map(({ key }) => (
                <NativeSelectOption key={key} value={key}>
                  {formatPeriod(key)}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            <p role="status" className="text-sm">
              {waiting === 0
                ? "Everything is sorted."
                : `${waiting} ${waiting === 1 ? "payee needs" : "payees need"} sorting.`}
            </p>
          </div>
          <datalist id="categories">
            {[...categories].map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          <ul className="mt-4 divide-y border-t">
            {groups.map((group) => (
              <PayeeRow key={`${group.currency} ${group.payee}`} group={group} />
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function PayeeRow({ group }: { group: PayeeGroup }) {
  const { payee, currency, totalMinor, rows, kind, category, needsCategory } = group;
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: async (rule: { kind: TransactionKind; category: string | null }) => {
      const result = payeeRuleSchema.safeParse({ payee, ...rule });
      if (!result.success) {
        throw new Error(result.error.issues[0]?.message ?? "Check the category and try again.");
      }
      await savePayeeRule(result.data);
      await client.invalidateQueries({ queryKey: transactionsQuery.queryKey });
    },
  });

  function saveCategory(input: string) {
    const name = input.trim() || null;
    if (name !== category) save.mutate({ kind: "spending", category: name });
  }

  return (
    <li className="py-3" aria-label={payee}>
      <div className="grid gap-2 sm:grid-cols-[1fr_auto_11rem] sm:items-center sm:gap-3">
        <div className="min-w-0">
          <p className="truncate">{payee}</p>
          <p className="text-sm text-muted-foreground tabular-nums">
            {rows.length} {rows.length === 1 ? "transaction" : "transactions"},{" "}
            {formatMoney(totalMinor, currency)}
            {needsCategory && (
              <span className="ml-2 rounded-sm bg-secondary px-1.5 py-0.5 text-foreground">
                {kind ? "Needs a category" : "Counted in different ways"}
              </span>
            )}
          </p>
        </div>
        <NativeSelect
          aria-label={`How ${payee} counts`}
          className="w-full"
          value={kind ?? ""}
          disabled={save.isPending}
          onChange={(event) => {
            const next = event.target.value as TransactionKind;
            save.mutate({ kind: next, category: next === "spending" ? category : null });
          }}
        >
          {!kind && <NativeSelectOption value="">Choose…</NativeSelectOption>}
          {transactionKinds.map((option) => (
            <NativeSelectOption key={option} value={option}>
              {kindLabels[option]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        {kind === "spending" ? (
          <Input
            // Remounts when the saved category changes, so the field shows its stored spelling.
            key={category}
            aria-label={`Category for ${payee}`}
            list="categories"
            placeholder="Category"
            maxLength={50}
            autoComplete="off"
            defaultValue={category ?? ""}
            onBlur={(event) => saveCategory(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
            }}
          />
        ) : (
          <span className="hidden sm:block" />
        )}
      </div>
      {save.error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {save.error.message}
        </p>
      )}
      <details className="mt-1 text-sm">
        <summary className="w-fit cursor-pointer text-muted-foreground hover:text-foreground">
          Show transactions
        </summary>
        <table className="mt-2 w-full tabular-nums">
          <tbody>
            {rows.map(({ id, bookedOn, label, amountMinor }) => (
              <tr key={id} className="align-top">
                <td className="py-1 pr-3 whitespace-nowrap text-muted-foreground">
                  {formatDay(bookedOn)}
                </td>
                <td className="w-full py-1 pr-3 break-words">{label}</td>
                <td className="py-1 text-right whitespace-nowrap">
                  {formatMoney(amountMinor, currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </li>
  );
}
