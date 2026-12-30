import { parseAmount } from "./money";

/** One line of a bank's CSV export. */
export interface BankCsvRow {
  /** The account's name in the export. */
  account: string;
  bookedOn: string;
  label: string;
  /** The bank's tidied name for the other party. Steadier than the label, which often holds a date. */
  payee: string;
  /** The bank's own broad category, used only as a first guess. */
  bankCategory: string;
  /** Negative means money going out. */
  amountMinor: number;
  /** The account's balance at the end of that day, when the export has it. */
  balanceMinor: number | null;
  /** The same for the same line in any export, so importing twice adds nothing. */
  importKey: string;
}

/** BoursoBank has used French and English headers for the same columns. */
const columns = {
  date: ["Date Opération", "dateOp"],
  label: ["Libellé", "label"],
  payee: ["Libellé Suggéré", "supplierFound"],
  category: ["Catégorie Parente", "categoryParent"],
  account: ["Libellé Compte", "accountLabel"],
  amount: ["Montant", "amount"],
  balance: ["accountbalance"],
};

function splitCsv(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === delimiter) {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (char !== "\r") field += char;
  }
  if (field !== "" || row.length > 0) rows.push([...row, field]);
  return rows.filter((cells) => cells.some((cell) => cell.trim() !== ""));
}

/** Accepts 2026-11-30 and 30/11/2026. */
function readDate(input: string): string | null {
  const text = input.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : null;
}

/** "Cotisation Offre 11/2026" names its month, which would make it a new payee every month. */
const withoutMonth = (payee: string) => payee.replace(/\s*:?\s*\d{2}\/\d{4}$/, "") || payee;

/**
 * Reads a BoursoBank "export des opérations" file.
 * Throws a message meant for the person importing when the file can't be read.
 */
export function parseBankCsv(text: string, currency = "EUR"): BankCsvRow[] {
  const [header = [], ...lines] = splitCsv(text.replace(/^\uFEFF/, ""), ";");
  const names = header.map((name) => name.trim());
  const find = (options: string[]) => names.findIndex((name) => options.includes(name));
  // Some exports call both the amount and the running balance "Solde": the amount comes first.
  const amountAt = find(columns.amount) >= 0 ? find(columns.amount) : names.indexOf("Solde");
  const lastSolde = names.lastIndexOf("Solde");
  const balanceAt =
    find(columns.balance) >= 0 || lastSolde === amountAt ? find(columns.balance) : lastSolde;
  const at = {
    date: find(columns.date),
    label: find(columns.label),
    payee: find(columns.payee),
    category: find(columns.category),
    account: find(columns.account),
  };
  if (at.date < 0 || at.label < 0 || amountAt < 0) {
    throw new Error("This isn't a BoursoBank CSV export. Nothing was imported.");
  }

  const seen = new Map<string, number>();
  return lines.map((cells, index) => {
    const cell = (position: number) => (position >= 0 ? (cells[position] ?? "").trim() : "");
    const where = `Line ${index + 2}`;
    const bookedOn = readDate(cell(at.date));
    if (!bookedOn) throw new Error(`${where}: the date can't be read. Nothing was imported.`);
    const amountMinor = parseAmount(cell(amountAt), currency);
    if (amountMinor === null) {
      throw new Error(`${where}: the amount can't be read. Nothing was imported.`);
    }
    const label = cell(at.label);
    // Two identical lines on one day are two payments, so each gets its own number.
    const line = `${bookedOn}|${amountMinor}|${label}`;
    const occurrence = seen.get(line) ?? 0;
    seen.set(line, occurrence + 1);
    return {
      account: cell(at.account) || "BoursoBank",
      bookedOn,
      label,
      payee: withoutMonth(cell(at.payee) || label),
      bankCategory: cell(at.category),
      amountMinor,
      balanceMinor: parseAmount(cell(balanceAt), currency),
      importKey: `${line}|${occurrence}`,
    };
  });
}
