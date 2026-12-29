import { type BankAccount, bankAccountSchema, type CreateBankAccount } from "@open-wallet/shared";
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

export function createAccount(input: CreateBankAccount) {
  return request("/accounts", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
}
