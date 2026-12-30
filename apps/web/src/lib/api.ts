import {
  type BankAccount,
  bankAccountSchema,
  type CreateBankAccount,
  type Estimate,
  type EstimateInput,
  type ExportFile,
  estimateSchema,
  type ImportResult,
  type Income,
  type IncomeInput,
  importResultSchema,
  incomeSchema,
  type PayeeRule,
  type Subscription,
  type SubscriptionInput,
  subscriptionSchema,
  type Transaction,
  transactionSchema,
} from "@open-wallet/shared";
import { QueryClient, queryOptions } from "@tanstack/react-query";
import { createAuthClient } from "better-auth/react";
import { z } from "zod";

export const authClient = createAuthClient();
export const queryClient = new QueryClient();

async function request(path: string, init?: RequestInit): Promise<unknown> {
  const response = await fetch(`/api${path}`, init);
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.message ?? `Request failed (${response.status})`);
  return body;
}

export const setupQuery = queryOptions({
  queryKey: ["setup"],
  queryFn: async () => z.object({ needsOwner: z.boolean() }).parse(await request("/setup")),
});

export const accountsQuery = queryOptions({
  queryKey: ["accounts"],
  queryFn: async (): Promise<BankAccount[]> =>
    z.array(bankAccountSchema).parse(await request("/accounts")),
});

export const subscriptionsQuery = queryOptions({
  queryKey: ["subscriptions"],
  queryFn: async (): Promise<Subscription[]> =>
    z.array(subscriptionSchema).parse(await request("/subscriptions")),
});

function send(method: "POST" | "PUT", path: string, input: unknown) {
  return request(path, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
}

export const createAccount = (input: CreateBankAccount) => send("POST", "/accounts", input);

/** Updates the subscription with this id, or creates one when there is no id. */
export const saveSubscription = (input: SubscriptionInput, id?: string) =>
  id ? send("PUT", `/subscriptions/${id}`, input) : send("POST", "/subscriptions", input);

export const deleteSubscription = (id: string) =>
  request(`/subscriptions/${id}`, { method: "DELETE" });

export const incomesQuery = queryOptions({
  queryKey: ["incomes"],
  queryFn: async (): Promise<Income[]> => z.array(incomeSchema).parse(await request("/incomes")),
});

/** Updates the income with this id, or creates one when there is no id. */
export const saveIncome = (input: IncomeInput, id?: string) =>
  id ? send("PUT", `/incomes/${id}`, input) : send("POST", "/incomes", input);

export const deleteIncome = (id: string) => request(`/incomes/${id}`, { method: "DELETE" });

export const estimatesQuery = queryOptions({
  queryKey: ["estimates"],
  queryFn: async (): Promise<Estimate[]> =>
    z.array(estimateSchema).parse(await request("/estimates")),
});

/** Replaces the category's existing estimate in this currency, if there is one. */
export const saveEstimate = (input: EstimateInput) => send("PUT", "/estimates", input);

export const deleteEstimate = (id: string) => request(`/estimates/${id}`, { method: "DELETE" });

export const importData = (file: ExportFile) => send("POST", "/import", file);

export const transactionsQuery = queryOptions({
  queryKey: ["transactions"],
  queryFn: async (): Promise<Transaction[]> =>
    z.array(transactionSchema).parse(await request("/transactions")),
});

/** Adds the lines of a bank's CSV export that aren't there yet. */
export const importBankCsv = async (csv: string): Promise<ImportResult> =>
  importResultSchema.parse(await send("POST", "/transactions/import", { csv }));

/** Decides how every transaction with this payee counts, including later imports. */
export const savePayeeRule = (rule: PayeeRule) => send("PUT", "/transactions/rules", rule);
