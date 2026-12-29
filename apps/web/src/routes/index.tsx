import { type BankAccount, formatMoney } from "@open-wallet/shared";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { AddAccountForm, accountTypeLabels } from "@/components/add-account-form";
import { Button } from "@/components/ui/button";
import { accountsQuery, authClient, queryClient } from "@/lib/api";

export const Route = createFileRoute("/")({
  beforeLoad: async () => {
    const { data, error } = await authClient.getSession();
    if (error) throw new Error("The server isn't responding. Check that it is running.");
    if (!data) throw redirect({ to: "/login" });
  },
  loader: () => queryClient.ensureQueryData(accountsQuery),
  component: AccountsPage,
});

function AccountsPage() {
  const { data: accounts } = useSuspenseQuery(accountsQuery);
  const client = useQueryClient();
  const navigate = useNavigate();

  async function signOut() {
    await authClient.signOut();
    client.clear();
    await navigate({ to: "/login" });
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
      <header className="flex items-center justify-between">
        <span className="font-semibold text-primary">Open Wallet</span>
        <Button variant="ghost" onClick={signOut}>
          Sign out
        </Button>
      </header>
      <main className="mt-8 grid gap-10 md:grid-cols-[1fr_18rem]">
        <section aria-labelledby="accounts-title">
          <h1 id="accounts-title" className="text-2xl font-semibold tracking-tight">
            Accounts
          </h1>
          {accounts.length === 0 ? (
            <p className="mt-4 text-muted-foreground">
              No accounts yet. Add your first one to start tracking its balance.
            </p>
          ) : (
            <AccountList accounts={accounts} />
          )}
        </section>
        <AddAccountForm />
      </main>
    </div>
  );
}

function AccountList({ accounts }: { accounts: BankAccount[] }) {
  // Different currencies can't be added together, so each gets its own total.
  const totals = new Map<string, number>();
  for (const { currency, balanceMinor } of accounts) {
    totals.set(currency, (totals.get(currency) ?? 0) + balanceMinor);
  }
  return (
    <>
      <dl className="mt-2 flex flex-wrap gap-x-6">
        {[...totals].map(([currency, total]) => (
          <div key={currency} className="flex gap-2">
            <dt className="text-muted-foreground">Total {currency}</dt>
            <dd className="font-medium tabular-nums">{formatMoney(total, currency)}</dd>
          </div>
        ))}
      </dl>
      <ul className="mt-6 divide-y border-y">
        {accounts.map((account) => (
          <li key={account.id} className="flex items-baseline justify-between gap-4 py-4">
            <div className="min-w-0">
              <p className="truncate font-medium">{account.name}</p>
              <p className="truncate text-sm text-muted-foreground">
                {[account.institution, accountTypeLabels[account.type]].filter(Boolean).join(", ")}
              </p>
            </div>
            <p className="shrink-0 text-lg tabular-nums">
              {formatMoney(account.balanceMinor, account.currency)}
            </p>
          </li>
        ))}
      </ul>
    </>
  );
}
