/**
 * Amounts are always integers in the currency's minor unit (cents for EUR),
 * so sums are exact. Only convert at the edges: user input and display.
 */
export function minorUnitDigits(currency: string): number {
  return (
    new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions()
      .maximumFractionDigits ?? 2
  );
}

/**
 * Parses "1234.56", "1234,56" or "-1 234,56" into minor units.
 * Returns null for anything ambiguous or too precise rather than guessing.
 */
export function parseAmount(input: string, currency: string): number | null {
  const digits = minorUnitDigits(currency);
  const match = /^([+-]?)(\d+)(?:[.,](\d+))?$/.exec(input.replace(/\s/g, "").replace("−", "-"));
  if (!match) return null;
  const [, sign, whole = "", fraction = ""] = match;
  if (fraction.length > digits) return null;
  const minor = Number(whole + fraction.padEnd(digits, "0"));
  if (!Number.isSafeInteger(minor)) return null;
  return sign === "-" && minor !== 0 ? -minor : minor;
}

export function formatMoney(minor: number, currency: string, locale?: string): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(
    minor / 10 ** minorUnitDigits(currency),
  );
}

/** The inverse of parseAmount, for filling in a form field. */
export function toAmountInput(minor: number, currency: string): string {
  const digits = minorUnitDigits(currency);
  return (minor / 10 ** digits).toFixed(digits);
}
