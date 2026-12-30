import { z } from "zod";
import { categoryNameSchema } from "./categories";

/**
 * What a movement on an account means for the budget.
 * Transfers between your own accounts are left out of every total.
 */
export const transactionKinds = ["income", "spending", "saving", "transfer"] as const;
export type TransactionKind = (typeof transactionKinds)[number];

export const kindLabels: Record<TransactionKind, string> = {
  income: "Income",
  spending: "Spending",
  saving: "Savings and investing",
  transfer: "Transfer between my accounts",
};

export const transactionSchema = z.object({
  id: z.uuid(),
  bookedOn: z.string(),
  label: z.string(),
  payee: z.string(),
  /** Negative means money going out. */
  amountMinor: z.number().int(),
  currency: z.string(),
  account: z.string(),
  kind: z.enum(transactionKinds),
  /** Only spending has a category. Null until one is chosen. */
  category: z.string().nullable(),
});
export type Transaction = z.infer<typeof transactionSchema>;

/** How every transaction with this payee is counted, now and in later imports. */
export const payeeRuleSchema = z.object({
  payee: z.string().trim().min(1).max(300),
  kind: z.enum(transactionKinds),
  category: categoryNameSchema.nullable(),
});
export type PayeeRule = z.infer<typeof payeeRuleSchema>;

export const importResultSchema = z.object({
  imported: z.number().int(),
  alreadyThere: z.number().int(),
  from: z.string(),
  to: z.string(),
  accounts: z.array(z.string()),
});
export type ImportResult = z.infer<typeof importResultSchema>;

/** BoursoBank's broad categories under the names this app suggests. Others keep the bank's name. */
const bankCategoryNames: Record<string, string> = {
  "Abonnements & téléphonie": "Phone and internet",
  "Auto & Moto": "Car",
  Santé: "Health",
  Logement: "Real estate",
  Alimentation: "Food",
  "Impôts & Taxes": "Taxes",
  "Voyages & Transports": "Transport",
  "Vie quotidienne": "Everyday",
  "Services financiers & professionnels": "Bank fees",
  "Loisirs et sorties": "Leisure",
  "Retraits cash": "Cash",
};
/** Says nothing about what the money was for, so the category is left for the owner to choose. */
const vagueBankCategories = ["", "Non catégorisé", "Virements émis", "Virements reçus"];

/** A first guess from the bank's own category. The owner's rules replace it. */
export function guessKind(row: { bankCategory: string; amountMinor: number }): {
  kind: TransactionKind;
  category: string | null;
} {
  const { bankCategory, amountMinor } = row;
  if (bankCategory.startsWith("Mouvements internes")) return { kind: "transfer", category: null };
  if (bankCategory.startsWith("Dépenses d'épargne")) return { kind: "saving", category: null };
  if (amountMinor > 0) return { kind: "income", category: null };
  if (vagueBankCategories.includes(bankCategory)) return { kind: "spending", category: null };
  return {
    kind: "spending",
    category: (bankCategoryNames[bankCategory] ?? bankCategory).slice(0, 50),
  };
}

/**
 * One guess per payee, so a payee the bank filed under several categories still counts one way.
 * Follows the side the payee's money mostly moves: a shop that refunds part of a purchase stays
 * spending, and the refund lowers its category.
 */
export function guessPayeeKinds(
  rows: { payee: string; bankCategory: string; amountMinor: number }[],
): Map<string, ReturnType<typeof guessKind>> {
  const byPayee = new Map<string, typeof rows>();
  for (const row of rows) byPayee.set(row.payee, [...(byPayee.get(row.payee) ?? []), row]);
  const guesses = new Map<string, ReturnType<typeof guessKind>>();
  for (const [payee, payeeRows] of byPayee) {
    const net = payeeRows.reduce((sum, row) => sum + row.amountMinor, 0);
    const mainSide = payeeRows.filter((row) => row.amountMinor > 0 === net > 0);
    const votes = new Map<string, { guess: ReturnType<typeof guessKind>; count: number }>();
    for (const row of mainSide.length > 0 ? mainSide : payeeRows) {
      const guess = guessKind(row);
      const key = `${guess.kind} ${guess.category ?? ""}`;
      votes.set(key, { guess, count: (votes.get(key)?.count ?? 0) + 1 });
    }
    // The first seen wins a tie: Map keeps insertion order and the sort is stable.
    const [winner] = [...votes.values()].sort((a, b) => b.count - a.count);
    if (winner) guesses.set(payee, winner.guess);
  }
  return guesses;
}
