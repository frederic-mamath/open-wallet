import { expect, it } from "vitest";
import { type Actual, averageActual, buildActuals, listPeriods } from "./actual";
import { parseBankCsv } from "./bank-csv";
import { guessKind, guessPayeeKinds } from "./transactions";

const header =
  '"Date Opération";"Date Valeur";Libellé;"Libellé Suggéré";Catégorie;"Catégorie Parente";Solde;Commentaire;"Numéro Compte";"Libellé Compte";Solde;Pointage';
const line = (date: string, label: string, payee: string, parent: string, amount: string) =>
  `${date};${date};"${label}";${payee};x;"${parent}";"${amount}";;000123;Main;1982.78;Non`;
const file = [
  `\uFEFF${header}`,
  line("2026-11-30", "CARTE 27/11/26 SHOP CB*1", "Shop", "Vie quotidienne", "-1 499,00"),
  line("2026-11-30", "CARTE 29/11/26 APP CB*1", "App", "Vie quotidienne", "-0,99"),
  line("2026-11-30", "CARTE 29/11/26 APP CB*1", "App", "Vie quotidienne", "-0,99"),
  line("2026-11-27", "VIR from savings", "Savings", "Mouvements internes créditeurs", "1 500,00"),
  line("2026-11-27", "VIR Épargne", "Plan", "Dépenses d'épargne", "-10,00"),
  line("2026-11-17", "VIR SEPA Broker", "Broker", "Virements émis", "-340,00"),
  line("2026-11-03", "VIR SEPA EMPLOYER", "Employer", "Santé", "3 411,90"),
  line(
    "2026-10-05",
    "PRLV SEPA Telecom",
    '"Telecom : 10/2026"',
    "Abonnements & téléphonie",
    "-56,98",
  ),
  "",
].join("\r\n");

it("reads a BoursoBank export", () => {
  const rows = parseBankCsv(file);
  expect(rows).toHaveLength(8);
  expect(rows[0]).toEqual({
    account: "Main",
    bookedOn: "2026-11-30",
    label: "CARTE 27/11/26 SHOP CB*1",
    payee: "Shop",
    bankCategory: "Vie quotidienne",
    amountMinor: -149_900,
    balanceMinor: 198_278,
    importKey: "2026-11-30|-149900|CARTE 27/11/26 SHOP CB*1|0",
  });
  // A month at the end of the payee is dropped, so one rule covers every month.
  expect(rows[7]?.payee).toBe("Telecom");
  // Identical lines stay two payments, and get the same keys in every export.
  expect(rows[1]?.importKey).not.toBe(rows[2]?.importKey);
  expect(parseBankCsv(file).map((row) => row.importKey)).toEqual(rows.map((r) => r.importKey));
});

it("reads the older English headers and dates", () => {
  const old =
    'dateOp;dateVal;label;category;categoryParent;supplierFound;amount;comment;accountNum;accountLabel;accountbalance\n05/10/2026;05/10/2026;"PRLV ""X""";a;b;;-5,00;;1;Main;10.00\n';
  expect(parseBankCsv(old)).toMatchObject([
    { bookedOn: "2026-10-05", label: 'PRLV "X"', payee: 'PRLV "X"', amountMinor: -500 },
  ]);
});

it("refuses files it can't read rather than guessing", () => {
  expect(() => parseBankCsv("a,b,c\n1,2,3")).toThrow("isn't a BoursoBank CSV export");
  const broken = file.replace("-0,99", "-0,999");
  expect(() => parseBankCsv(broken)).toThrow("Line 3: the amount can't be read");
});

it("guesses what each line is from the bank's category", () => {
  const guesses = parseBankCsv(file).map((row) => guessKind(row));
  expect(guesses).toEqual([
    { kind: "spending", category: "Everyday" },
    { kind: "spending", category: "Everyday" },
    { kind: "spending", category: "Everyday" },
    { kind: "transfer", category: null },
    { kind: "saving", category: null },
    { kind: "spending", category: null },
    { kind: "income", category: null },
    { kind: "spending", category: "Phone and internet" },
  ]);
});

it("totals a period, leaving transfers out", () => {
  const rows = parseBankCsv(file).map((row) => ({
    ...row,
    ...guessKind(row),
    currency: "EUR",
  }));
  const periods = listPeriods(rows);
  expect(periods).toEqual([
    { key: "2026", months: 2 },
    { key: "2026-11", months: 1 },
    { key: "2026-10", months: 1 },
  ]);
  expect(buildActuals(rows, { key: "2026-11", months: 1 })).toEqual([
    {
      currency: "EUR",
      months: 1,
      incomeTotal: 341_190,
      spendingTotal: 184_098,
      savingTotal: 1_000,
      leftTotal: 156_092,
      incomes: [{ name: "Employer", totalMinor: 341_190 }],
      categories: [
        { category: "Everyday", totalMinor: 150_098 },
        { category: null, totalMinor: 34_000 },
      ],
    },
  ]);
  expect(buildActuals(rows, { key: "2026", months: 2 })[0]).toMatchObject({
    months: 2,
    spendingTotal: 189_796,
  });
  expect(buildActuals(rows, { key: "2025", months: 1 })).toEqual([]);
});

it("guesses one way per payee", () => {
  const row = (payee: string, bankCategory: string, amountMinor: number) => ({
    payee,
    bankCategory,
    amountMinor,
  });
  const guesses = guessPayeeKinds([
    // Filed under three categories by the bank: the most common one wins.
    row("Car maker", "Abonnements & téléphonie", -999),
    row("Car maker", "Auto & Moto", -1_200),
    row("Car maker", "Auto & Moto", -800),
    // A refund doesn't turn a shop into income.
    row("Shop", "Vie quotidienne", 2_000),
    row("Shop", "Vie quotidienne", -9_000),
    // Money that only comes in is income, whatever the bank filed it under.
    row("Benefits", "Santé", 150_000),
    row("Own savings", "Virements émis", -5_000),
    row("Own savings", "Mouvements internes débiteurs", -5_000),
    row("Own savings", "Mouvements internes débiteurs", -5_000),
  ]);
  expect(Object.fromEntries(guesses)).toEqual({
    "Car maker": { kind: "spending", category: "Car" },
    Shop: { kind: "spending", category: "Everyday" },
    Benefits: { kind: "income", category: null },
    "Own savings": { kind: "transfer", category: null },
  });
});

it("averages a period without losing a cent", () => {
  const year: Actual = {
    currency: "EUR",
    months: 12,
    incomeTotal: 1_000,
    spendingTotal: 700,
    savingTotal: 100,
    leftTotal: 200,
    incomes: [
      { name: "A", totalMinor: 500 },
      { name: "B", totalMinor: 500 },
    ],
    categories: [
      { category: "Food", totalMinor: 350 },
      { category: null, totalMinor: 350 },
      // A refund larger than the spending.
      { category: "Shop", totalMinor: -5 },
      { category: "Car", totalMinor: 5 },
    ],
  };
  const month = averageActual(year);
  // Each income alone rounds to 42, which would add up to 84 beside a total of 83.
  expect(month.incomes.map(({ totalMinor }) => totalMinor)).toEqual([42, 41]);
  expect(month.categories.map(({ totalMinor }) => totalMinor)).toEqual([29, 29, 0, 0]);
  expect(month).toMatchObject({
    months: 1,
    incomeTotal: 83,
    spendingTotal: 58,
    savingTotal: 8,
    leftTotal: 17,
  });
  const oneMonth = { ...year, months: 1 };
  expect(averageActual(oneMonth)).toBe(oneMonth);
});
