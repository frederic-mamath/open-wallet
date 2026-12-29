import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, expect, it } from "vitest";
import { buildApp } from "../src/app";
import { createAuth } from "../src/auth";
import { connectDatabase } from "../src/db/client";
import { bankAccount, transaction, user } from "../src/db/schema";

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
