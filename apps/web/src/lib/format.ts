import { formatMoney } from "@open-wallet/shared";

/** Shows a yearly total as its monthly average. */
export const formatMonthly = (yearlyMinor: number, currency: string) =>
  formatMoney(Math.round(yearlyMinor / 12), currency);
