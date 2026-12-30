import { accountTypes, type Frequency, frequencies, transactionKinds } from "@open-wallet/shared";
import {
  bigint,
  date,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth-schema";

export * from "./auth-schema";

const createdAt = timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const userId = () =>
  text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });

export const bankAccountType = pgEnum("bank_account_type", accountTypes);

export const bankAccount = pgTable(
  "bank_account",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: userId(),
    name: text("name").notNull(),
    institution: text("institution"),
    type: bankAccountType("type").notNull(),
    currency: text("currency").notNull(),
    openingBalanceMinor: bigint("opening_balance_minor", { mode: "number" }).notNull().default(0),
    createdAt,
  },
  (t) => [index().on(t.userId)],
);

export const category = pgTable(
  "category",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: userId(),
    name: text("name").notNull(),
    createdAt,
  },
  (t) => [unique().on(t.userId, t.name)],
);

export const transactionKind = pgEnum("transaction_kind", transactionKinds);

export const transaction = pgTable(
  "transaction",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bankAccountId: uuid("bank_account_id")
      .notNull()
      .references(() => bankAccount.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id").references(() => category.id, { onDelete: "set null" }),
    bookedOn: date("booked_on").notNull(),
    label: text("label").notNull(),
    /** The bank's tidied name for the other party. Rules are keyed on it. */
    payee: text("payee").notNull(),
    kind: transactionKind("kind").notNull(),
    /** Minor units of the bank account's currency. Negative means money going out. */
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    /** Identifies the source row, so importing the same file twice adds nothing. */
    importKey: text("import_key"),
    createdAt,
  },
  (t) => [
    unique().on(t.bankAccountId, t.importKey),
    index().on(t.bankAccountId, t.bookedOn),
    index().on(t.categoryId),
    index().on(t.payee),
  ],
);

export const paymentFrequency = pgEnum(
  "payment_frequency",
  frequencies as [Frequency, ...Frequency[]],
);

export const subscription = pgTable(
  "subscription",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: userId(),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => category.id),
    name: text("name").notNull(),
    /** Price of one payment, in minor units of the currency. Always positive. */
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    currency: text("currency").notNull(),
    frequency: paymentFrequency("frequency").notNull(),
    createdAt,
  },
  (t) => [index().on(t.userId), index().on(t.categoryId)],
);

export const income = pgTable(
  "income",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: userId(),
    name: text("name").notNull(),
    /** One payment, in minor units of the currency. Always positive. */
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    currency: text("currency").notNull(),
    frequency: paymentFrequency("frequency").notNull(),
    createdAt,
  },
  (t) => [index().on(t.userId)],
);

export const estimate = pgTable(
  "estimate",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: userId(),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => category.id),
    /** One month of everyday spending, in minor units of the currency. Always positive. */
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    currency: text("currency").notNull(),
    createdAt,
  },
  (t) => [unique().on(t.categoryId, t.currency), index().on(t.userId)],
);

/** The owner's decision on how one payee's transactions count, applied to later imports too. */
export const payeeRule = pgTable(
  "payee_rule",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: userId(),
    payee: text("payee").notNull(),
    kind: transactionKind("kind").notNull(),
    categoryId: uuid("category_id").references(() => category.id, { onDelete: "set null" }),
    createdAt,
  },
  (t) => [unique().on(t.userId, t.payee)],
);
