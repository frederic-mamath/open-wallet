import { currencySchema, parseAmount } from "@open-wallet/shared";

/** Reads an amount and its currency from form fields, or throws a message to show. */
export function readMoney(amount: unknown, currencyInput: unknown) {
  const currency = String(currencyInput).trim().toUpperCase();
  if (!currencySchema.safeParse(currency).success) {
    throw new Error("Enter a three-letter currency code, such as EUR.");
  }
  const minor = parseAmount(String(amount), currency);
  if (minor === null) {
    throw new Error("Enter the amount as a plain number, such as 1234.56.");
  }
  return { currency, minor };
}
