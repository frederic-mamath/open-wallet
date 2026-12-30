import { exportFileSchema } from "@open-wallet/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { type ChangeEvent, useRef } from "react";
import { Button } from "@/components/ui/button";
import { importBankCsv, importData } from "@/lib/api";
import { formatDay } from "@/lib/format";

export const Route = createFileRoute("/_app/data")({ component: DataPage });

const count = (items: unknown[], noun: string) =>
  `${items.length} ${noun}${items.length === 1 ? "" : "s"}`;

async function readExportFile(file: File) {
  const content = await file
    .text()
    .then(JSON.parse)
    .catch(() => null);
  const result = exportFileSchema.safeParse(content);
  if (result.success) return result.data;
  const where = result.error.issues[0]?.path.join(".");
  throw new Error(
    content?.app === "open-wallet" && where
      ? `This export has a problem at ${where}. Nothing was imported.`
      : "This isn't an Open Wallet export. Nothing was imported.",
  );
}

function DataPage() {
  const client = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const load = useMutation({
    mutationFn: async (file: File) => {
      const data = await readExportFile(file);
      const { accounts, incomes, subscriptions, estimates, transactions } = data;
      const summary = `${count(incomes, "income")}, ${count(subscriptions, "subscription")}, ${count(estimates, "estimate")}, ${count(transactions, "transaction")} and ${count(accounts, "account")}`;
      if (!window.confirm(`Replace everything in Open Wallet with ${summary} from this file?`)) {
        return null;
      }
      await importData(data);
      await client.invalidateQueries();
      return `Imported ${summary}.`;
    },
  });

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ""; // so choosing the same file again still works
    if (file) load.mutate(file);
  }

  return (
    <div className="max-w-xl">
      <h1 className="text-2xl font-semibold tracking-tight">Data</h1>
      <BankImport />
      <h2 className="mt-8 text-lg font-semibold">Export</h2>
      <p className="mt-1 mb-4 text-muted-foreground">
        Download everything in Open Wallet as one JSON file, bank transactions included.
      </p>
      <Button asChild>
        <a href="/api/export" download>
          Export JSON
        </a>
      </Button>
      <h2 className="mt-10 text-lg font-semibold">Import</h2>
      <p className="mt-1 mb-4 text-muted-foreground">
        Load a file exported from Open Wallet. It replaces everything you have now.
      </p>
      <Button variant="outline" disabled={load.isPending} onClick={() => inputRef.current?.click()}>
        Import JSON
      </Button>
      <input
        ref={inputRef}
        type="file"
        accept="application/json,.json"
        aria-label="Export file"
        className="hidden"
        onChange={choose}
      />
      {load.error && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {load.error.message}
        </p>
      )}
      {load.data && (
        <p role="status" className="mt-4 text-sm">
          {load.data}
        </p>
      )}
    </div>
  );
}

/** Brings in a bank's own CSV export. Lines that are already there are skipped. */
function BankImport() {
  const client = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const load = useMutation({
    mutationFn: async (file: File) => {
      const result = await importBankCsv(await file.text());
      await client.invalidateQueries();
      return result;
    },
  });

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) load.mutate(file);
  }

  const result = load.data;
  const transactions = (n: number) => `${n} ${n === 1 ? "transaction" : "transactions"}`;
  return (
    <>
      <h2 className="mt-8 text-lg font-semibold">Bank transactions</h2>
      <p className="mt-1 mb-4 text-muted-foreground">
        Add a CSV exported from BoursoBank. Transactions you already imported are skipped, so
        exports may overlap.
      </p>
      <Button disabled={load.isPending} onClick={() => inputRef.current?.click()}>
        {load.isPending ? "Importing…" : "Import bank CSV"}
      </Button>
      <input
        ref={inputRef}
        type="file"
        accept="text/csv,.csv"
        aria-label="Bank CSV file"
        className="hidden"
        onChange={choose}
      />
      {load.error && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {load.error.message}
        </p>
      )}
      {result && (
        <p role="status" className="mt-4 text-sm">
          {result.imported === 0
            ? `Nothing new. All ${transactions(result.alreadyThere)} were already there.`
            : `Imported ${transactions(result.imported)} from ${formatDay(result.from)} to ${formatDay(result.to)} into ${result.accounts.join(" and ")}.`}
          {result.imported > 0 &&
            result.alreadyThere > 0 &&
            ` ${result.alreadyThere} more ${result.alreadyThere === 1 ? "was" : "were"} already there.`}{" "}
          {result.imported > 0 && (
            <Link to="/transactions" className="text-primary underline underline-offset-4">
              Sort them
            </Link>
          )}
        </p>
      )}
    </>
  );
}
