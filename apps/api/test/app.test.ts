import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, expect, it } from "vitest";
import { buildApp } from "../src/app";
import { createAuth } from "../src/auth";
import { connectDatabase } from "../src/db/client";
import { bankAccount, category, subscription, transaction, user } from "../src/db/schema";

// Each run gets its own throwaway database on this server (`pnpm db:up` starts it).
const serverUrl =
  process.env.TEST_DATABASE_URL ?? "postgres://openwallet:openwallet@localhost:5433/openwallet";
const appUrl = "http://localhost:3000";
const name = `test_${randomUUID().replaceAll("-", "")}`;
const admin = new pg.Client({ connectionString: serverUrl });

let connection: Awaited<ReturnType<typeof connectDatabase>>;
let app: Awaited<ReturnType<typeof buildApp>>;
let cookie: string;

const signUp = (email: string) =>
  app.inject({
    method: "POST",
    url: "/api/auth/sign-up/email",
    headers: { origin: appUrl },
    payload: { name: "Owner", email, password: "correct horse battery" },
  });

beforeAll(async () => {
  await admin.connect();
  await admin.query(`create database ${name}`);
  const url = new URL(serverUrl);
  url.pathname = name;
  connection = await connectDatabase(url.href, new URL("../drizzle", import.meta.url));
  const auth = createAuth(connection.db, { appUrl, secret: "test-secret-that-is-long-enough!" });
  app = await buildApp({ db: connection.db, auth, appUrl });

  expect((await app.inject("/api/setup")).json()).toEqual({ needsOwner: true });
  const response = await signUp("owner@example.com");
  expect(response.statusCode).toBe(200);
  cookie = response.cookies.map((c) => `${c.name}=${encodeURIComponent(c.value)}`).join("; ");
});

afterAll(async () => {
  await app?.close();
  await connection?.close();
  await admin.query(`drop database if exists ${name} with (force)`);
  await admin.end();
});

it("closes sign-up once there is an owner", async () => {
  expect((await signUp("intruder@example.com")).statusCode).toBe(403);
  expect((await app.inject("/api/setup")).json()).toEqual({ needsOwner: false });
});

it("requires a session", async () => {
  expect((await app.inject("/api/accounts")).statusCode).toBe(401);
  const post = await app.inject({ method: "POST", url: "/api/accounts", payload: {} });
  expect(post.statusCode).toBe(401);
});

it("rejects invalid accounts", async () => {
  const response = await app.inject({
    method: "POST",
    url: "/api/accounts",
    headers: { cookie },
    payload: { name: "", type: "checking", currency: "NOPE", openingBalanceMinor: 1.5 },
  });
  expect(response.statusCode).toBe(400);
  expect(response.json().issues.map((i: { path: string }) => i.path)).toEqual([
    "name",
    "currency",
    "openingBalanceMinor",
  ]);
});

it("computes balances, ignores duplicate imports and hides other users' accounts", async () => {
  const { db } = connection;
  const created = await app.inject({
    method: "POST",
    url: "/api/accounts",
    headers: { cookie },
    payload: { name: "Main", type: "checking", currency: "EUR", openingBalanceMinor: 10_000 },
  });
  expect(created.statusCode).toBe(201);

  const row = {
    bankAccountId: created.json().id,
    bookedOn: "2026-01-15",
    label: "Groceries",
    payee: "Grocer",
    kind: "spending" as const,
    amountMinor: -2_550,
    importKey: "row-1",
  };
  await db.insert(transaction).values(row).onConflictDoNothing();
  await db.insert(transaction).values(row).onConflictDoNothing();

  await db.insert(user).values({ id: "other", name: "Other", email: "other@example.com" });
  await db
    .insert(bankAccount)
    .values({ userId: "other", name: "Hidden", type: "cash", currency: "EUR" });

  const list = await app.inject({ url: "/api/accounts", headers: { cookie } });
  expect(list.json()).toMatchObject([{ name: "Main", institution: null, balanceMinor: 7_450 }]);
});

it("creates, edits and deletes subscriptions, reusing categories", async () => {
  const send = (method: "POST" | "PUT" | "DELETE", url: string, payload?: object) =>
    app.inject({ method, url, headers: { cookie }, payload });
  const list = async () =>
    (await app.inject({ url: "/api/subscriptions", headers: { cookie } })).json();
  const rent = {
    name: "Rent",
    category: "Real estate",
    amountMinor: 90_000,
    currency: "EUR",
    frequency: "monthly",
  };

  const created = await send("POST", "/api/subscriptions", rent);
  expect(created.statusCode).toBe(201);
  const { id } = created.json();
  const second = { ...rent, name: "Building fees", category: "real ESTATE" };
  expect((await send("POST", "/api/subscriptions", second)).statusCode).toBe(201);
  // The existing spelling wins, so one category never splits into two.
  expect((await list()).map((s: { category: string }) => s.category)).toEqual([
    "Real estate",
    "Real estate",
  ]);

  const edited = { ...rent, category: "Car", amountMinor: 5_000, frequency: "weekly" };
  expect((await send("PUT", `/api/subscriptions/${id}`, edited)).statusCode).toBe(204);
  expect(await list()).toContainEqual({ id, ...edited });

  expect((await send("POST", "/api/subscriptions", { ...rent, amountMinor: 0 })).statusCode).toBe(
    400,
  );
  expect((await send("DELETE", "/api/subscriptions/not-an-id")).statusCode).toBe(400);

  expect((await send("DELETE", `/api/subscriptions/${id}`)).statusCode).toBe(204);
  expect((await send("DELETE", `/api/subscriptions/${id}`)).statusCode).toBe(404);
  expect(await list()).toHaveLength(1);
});

it("keeps other users' subscriptions out of reach", async () => {
  const { db } = connection;
  await db.insert(user).values({ id: "third", name: "Third", email: "third@example.com" });
  const [theirs] = await db
    .insert(category)
    .values({ userId: "third", name: "Secret" })
    .returning();
  if (!theirs) throw new Error("Category was not created");
  const values = {
    name: "Private",
    amountMinor: 100,
    currency: "EUR",
    frequency: "monthly",
  } as const;
  const [row] = await db
    .insert(subscription)
    .values({ ...values, userId: "third", categoryId: theirs.id })
    .returning();
  const url = `/api/subscriptions/${row?.id}`;

  const list = await app.inject({ url: "/api/subscriptions", headers: { cookie } });
  expect(list.body).not.toContain("Private");
  const payload = { ...values, category: "Car" };
  const put = await app.inject({ method: "PUT", url, headers: { cookie }, payload });
  expect(put.statusCode).toBe(404);
  const del = await app.inject({ method: "DELETE", url, headers: { cookie } });
  expect(del.statusCode).toBe(404);
});

it("creates, edits and deletes incomes", async () => {
  const salary = { name: "Salary", amountMinor: 250_000, currency: "EUR", frequency: "monthly" };
  const headers = { cookie };
  const list = async () => (await app.inject({ url: "/api/incomes", headers })).json();

  const created = await app.inject({
    method: "POST",
    url: "/api/incomes",
    headers,
    payload: salary,
  });
  expect(created.statusCode).toBe(201);
  const url = `/api/incomes/${created.json().id}`;
  const raise = { ...salary, amountMinor: 260_000 };
  expect((await app.inject({ method: "PUT", url, headers, payload: raise })).statusCode).toBe(204);
  expect(await list()).toMatchObject([raise]);
  expect((await app.inject({ method: "DELETE", url, headers })).statusCode).toBe(204);
  expect(await list()).toEqual([]);
});

it("imports an export, replacing only the owner's data", async () => {
  const headers = { cookie };
  const exported = async () => (await app.inject({ url: "/api/export", headers })).json();
  const load = (payload: object) =>
    app.inject({ method: "POST", url: "/api/import", headers, payload });
  const money = { amountMinor: 1_000, currency: "EUR", frequency: "monthly" };
  const file = {
    app: "open-wallet",
    version: 1,
    accounts: [{ name: "Joint", type: "savings", currency: "EUR", openingBalanceMinor: 500 }],
    incomes: [{ name: "Salary", ...money }],
    subscriptions: [
      { name: "Fuel card", category: "Car", ...money },
      { name: "Rent", category: "Real estate", ...money },
    ],
    estimates: [{ category: "Car", amountMinor: 8_000, currency: "EUR" }],
    transactions: [
      {
        account: 0,
        bookedOn: "2026-01-02",
        label: "CARD 01/01 GARAGE",
        payee: "Garage",
        amountMinor: -500,
        kind: "spending",
        category: "Car",
        importKey: "2026-01-02|-500|CARD 01/01 GARAGE|0",
      },
    ],
    payeeRules: [{ payee: "Garage", kind: "spending", category: "Car" }],
  };

  expect((await load(file)).statusCode).toBe(204);
  expect(await exported()).toEqual(file);
  // Importing the same file again changes nothing.
  expect((await load(await exported())).statusCode).toBe(204);
  expect(await exported()).toEqual(file);

  const broken = { ...file, incomes: [{ name: "Salary", ...money, amountMinor: -1 }] };
  expect((await load(broken)).statusCode).toBe(400);
  expect(await exported()).toEqual(file);

  const orphan = { ...file, transactions: [{ ...file.transactions[0], account: 1 }] };
  expect((await load(orphan)).statusCode).toBe(400);
  expect(await exported()).toEqual(file);

  // Files exported before estimates and bank imports existed still work.
  const { estimates: _, transactions: __, payeeRules: ___, ...older } = file;
  expect((await load(older)).statusCode).toBe(204);
  expect(await exported()).toEqual({ ...file, estimates: [], transactions: [], payeeRules: [] });

  expect(await connection.db.$count(subscription)).toBe(3); // two imported, one of another user
  expect((await app.inject("/api/export")).statusCode).toBe(401);
});

it("keeps one estimate per category and currency", async () => {
  const headers = { cookie };
  const save = (payload: object) =>
    app.inject({ method: "PUT", url: "/api/estimates", headers, payload });
  const list = async () => (await app.inject({ url: "/api/estimates", headers })).json();

  expect((await save({ category: "Food", amountMinor: 40_000, currency: "EUR" })).statusCode).toBe(
    204,
  );
  await save({ category: "food", amountMinor: 45_000, currency: "EUR" });
  await save({ category: "Food", amountMinor: 1_000, currency: "USD" });
  expect(await list()).toMatchObject([
    { category: "Food", amountMinor: 45_000, currency: "EUR" },
    { category: "Food", amountMinor: 1_000, currency: "USD" },
  ]);
  expect((await save({ category: "Food", amountMinor: 0, currency: "EUR" })).statusCode).toBe(400);

  const [first] = await list();
  const url = `/api/estimates/${first.id}`;
  expect((await app.inject({ method: "DELETE", url, headers })).statusCode).toBe(204);
  expect((await app.inject({ method: "DELETE", url, headers })).statusCode).toBe(404);
  expect(await list()).toHaveLength(1);
  expect((await app.inject("/api/estimates")).statusCode).toBe(401);
});

it("imports a bank export once, sorts it by rule and matches the bank's balance", async () => {
  const headers = { cookie };
  const header =
    '"Date Opération";"Date Valeur";Libellé;"Libellé Suggéré";Catégorie;"Catégorie Parente";Solde;Commentaire;"Numéro Compte";"Libellé Compte";Solde;Pointage';
  const line = (date: string, payee: string, parent: string, amount: string, balance: string) =>
    `${date};${date};"VIR ${payee}";${payee};x;"${parent}";"${amount}";;000123;Courant;${balance};Non`;
  const november = [
    header,
    line("2026-11-30", "Shop", "Vie quotidienne", "-1 499,00", "1982.78"),
    line("2026-11-17", "Broker", "Virements émis", "-340,00", "3481.78"),
    line("2026-11-03", "Employer", "Santé", "3 411,90", "3821.78"),
  ].join("\n");
  const load = (csv: string) =>
    app.inject({ method: "POST", url: "/api/transactions/import", headers, payload: { csv } });
  const list = async () => (await app.inject({ url: "/api/transactions", headers })).json();
  const balance = async () =>
    (await app.inject({ url: "/api/accounts", headers }))
      .json()
      .find((account: { name: string }) => account.name === "Courant")?.balanceMinor;

  expect((await load("not,a,bank,file")).statusCode).toBe(400);
  expect(await list()).toEqual([]);

  const first = await load(november);
  expect(first.json()).toEqual({
    imported: 3,
    alreadyThere: 0,
    from: "2026-11-03",
    to: "2026-11-30",
    accounts: ["Courant"],
  });
  expect((await load(november)).json()).toMatchObject({ imported: 0, alreadyThere: 3 });
  expect(await balance()).toBe(198_278);
  expect(await list()).toMatchObject([
    { payee: "Shop", kind: "spending", category: "Everyday", amountMinor: -149_900 },
    { payee: "Broker", kind: "spending", category: null, currency: "EUR", account: "Courant" },
    { payee: "Employer", kind: "income", category: null },
  ]);

  const rule = (payload: object) =>
    app.inject({ method: "PUT", url: "/api/transactions/rules", headers, payload });
  const saving = await rule({ payee: "Broker", kind: "saving", category: "Ignored" });
  expect(saving.json()).toEqual({ updated: 1 });
  expect((await rule({ payee: "Shop", kind: "spending", category: "car" })).statusCode).toBe(200);
  expect((await rule({ payee: "Shop", kind: "nonsense", category: null })).statusCode).toBe(400);

  // A later export overlaps the first. Only new lines are added, already sorted by the rules.
  const december = [
    header,
    line("2026-12-17", "Broker", "Virements émis", "-340,00", "1642.78"),
    line("2026-11-30", "Shop", "Vie quotidienne", "-1 499,00", "1982.78"),
  ].join("\n");
  expect((await load(december)).json()).toMatchObject({ imported: 1, alreadyThere: 1 });
  expect(await balance()).toBe(164_278);
  // Older lines arriving afterwards leave today's balance alone.
  const october = [header, line("2026-10-05", "Shop", "Vie quotidienne", "-20,00", "9.99")];
  expect((await load(october.join("\n"))).json()).toMatchObject({ imported: 1 });
  expect(await balance()).toBe(164_278);
  expect(await list()).toMatchObject([
    { bookedOn: "2026-12-17", payee: "Broker", kind: "saving", category: null },
    { payee: "Shop", kind: "spending", category: "Car" },
    { payee: "Broker", kind: "saving", category: null },
    { payee: "Employer", kind: "income" },
    { bookedOn: "2026-10-05", payee: "Shop", kind: "spending", category: "Car" },
  ]);

  // Everything survives an export and import.
  const file = (await app.inject({ url: "/api/export", headers })).json();
  expect(file.transactions).toHaveLength(5);
  expect(file.payeeRules).toEqual([
    { payee: "Broker", kind: "saving", category: null },
    { payee: "Shop", kind: "spending", category: "Car" },
  ]);
  const restore = await app.inject({ method: "POST", url: "/api/import", headers, payload: file });
  expect(restore.statusCode).toBe(204);
  expect(await balance()).toBe(164_278);
  expect((await load(december)).json()).toMatchObject({ imported: 0, alreadyThere: 2 });

  expect((await app.inject("/api/transactions")).statusCode).toBe(401);
});
