import { formatMoney } from "@open-wallet/shared";

/** Shows a yearly total as its monthly average. */
export const formatMonthly = (yearlyMinor: number, currency: string) =>
  formatMoney(Math.round(yearlyMinor / 12), currency);

/** "November 2026" for "2026-11", and "2026" for a whole year. */
export function formatPeriod(key: string) {
  if (key.length === 4) return key;
  return new Date(`${key}-01T00:00:00`).toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });
}

export const formatDay = (day: string) =>
  new Date(`${day}T00:00:00`).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
