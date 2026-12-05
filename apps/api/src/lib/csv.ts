import { parseDateLoose, type DateFormat } from "./dates";

/* ------------------------------ parsing ------------------------------ */

export function detectDelimiter(text: string): string {
  const head = text.split(/\r?\n/).slice(0, 5).join("\n");
  const candidates = [",", ";", "\t", "|"];
  let best = ",";
  let bestCount = -1;
  for (const c of candidates) {
    const count = head.split(c).length - 1;
    if (count > bestCount) { best = c; bestCount = count; }
  }
  return best;
}

/** RFC-4180 style parser: quoted fields, escaped quotes, embedded newlines, BOM, CRLF. */
export function parseCsv(input: string, delimiter?: string): string[][] {
  const text = input.replace(/^\uFEFF/, "");
  const delim = delimiter || detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"' && field === "") {
      inQuotes = true;
    } else if (ch === delim) {
      row.push(field); field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      rows.push(row); row = [];
    } else field += ch;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

/* ------------------------------ numbers ------------------------------ */

/** Parses "1,23,456.78", "(250.00)", "₹ 1,200 Dr", "1.234,56", "-45" -> signed number (Dr/negative = minus). */
export function parseAmount(raw: string): number | null {
  let s = (raw ?? "").trim();
  if (!s) return null;
  let sign = 1;
  if (/^\(.*\)$/.test(s)) { sign = -1; s = s.slice(1, -1); }
  const suffix = s.match(/\b(dr|db|debit|cr|credit)\.?\s*$/i);
  if (suffix) {
    sign = /^(dr|db|debit)/i.test(suffix[1]) ? -1 : 1;
    s = s.slice(0, suffix.index);
  }
  s = s.replace(/[A-Za-z₹$€£¥\s]/g, "");
  if (s.startsWith("-")) { sign *= -1; s = s.slice(1); }
  else if (s.startsWith("+")) s = s.slice(1);
  if (s.endsWith("-")) { sign *= -1; s = s.slice(0, -1); }
  if (!s) return null;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma > -1 && lastDot > -1) {
    s = lastComma > lastDot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (lastComma > -1) {
    const decimals = s.length - lastComma - 1;
    s = decimals > 0 && decimals <= 2 && s.indexOf(",") === lastComma ? s.replace(",", ".") : s.replace(/,/g, "");
  }
  if (!/^\d*\.?\d+$|^\d+\.$/.test(s)) return null;
  const n = parseFloat(s);
  return Number.isFinite(n) ? sign * n : null;
}

/* ------------------------------ mapping ------------------------------ */

export interface CsvMapping {
  date: string;
  description?: string;
  amount?: string;
  debit?: string;
  credit?: string;
  type?: string;
  currency?: string;
  category?: string;
}

const PATTERNS: Array<[keyof CsvMapping, RegExp]> = [
  ["date", /^(txn\.?\s*|transaction\s*|posting\s*|value\s*|booking\s*)?date|^posted|^timestamp/i],
  ["debit", /debit|withdraw|paid\s*out|money\s*out|^dr\b/i],
  ["credit", /credit|deposit|paid\s*in|money\s*in|^cr\b/i],
  ["type", /^(txn\.?\s*|transaction\s*)?type$|dr\s*\/\s*cr|^direction/i],
  ["amount", /^amount|^amt|^value$|^sum$|^total$/i],
  ["currency", /^currency|^ccy|^cur$/i],
  ["category", /^category|^tag|^label/i],
  ["description", /desc|memo|narration|details|particulars|payee|merchant|note|reference|remarks/i],
];

export function detectMapping(headers: string[]): Partial<CsvMapping> {
  const used = new Set<number>();
  const out: Partial<CsvMapping> = {};
  for (const [field, re] of PATTERNS) {
    const idx = headers.findIndex((h, i) => !used.has(i) && re.test(h.trim()));
    if (idx >= 0) { out[field] = headers[idx]; used.add(idx); }
  }
  return out;
}

/* ------------------------------ normalisation ------------------------------ */

export type SignConvention = "auto" | "negativeIsExpense" | "positiveIsExpense";

export interface NormalizeOptions {
  dateFormat?: DateFormat;
  signConvention?: SignConvention;
  defaultCurrency: string;
}

export interface NormalizedRow {
  row: number; // 1-based data row number
  date: Date;
  description: string;
  amount: number; // signed: expense < 0, income > 0
  currency: string;
  category?: string;
}

export interface NormalizeResult {
  records: NormalizedRow[];
  errors: Array<{ row: number; reason: string }>;
  assumedAllExpenses: boolean;
}

const EXPENSE_WORDS = /(debit|^dr$|expense|withdraw|paid|purchase|payment|out)/i;
const INCOME_WORDS = /(credit|^cr$|income|deposit|received|refund|salary|in)$|^(credit|income|deposit|received|refund|salary)/i;

export function normalizeRows(headers: string[], rows: string[][], mapping: CsvMapping, opts: NormalizeOptions): NormalizeResult {
  const col = (name?: string) => (name ? headers.indexOf(name) : -1);
  const iDate = col(mapping.date);
  const iDesc = col(mapping.description);
  const iAmt = col(mapping.amount);
  const iDebit = col(mapping.debit);
  const iCredit = col(mapping.credit);
  const iType = col(mapping.type);
  const iCur = col(mapping.currency);
  const iCat = col(mapping.category);

  const errors: NormalizeResult["errors"] = [];
  if (iDate < 0) throw new Error("A date column is required");
  if (iAmt < 0 && iDebit < 0 && iCredit < 0) throw new Error("Map an amount column (or debit/credit columns)");

  interface Draft { row: number; date: Date; description: string; amount: number; hasExplicitSign: boolean; currency: string; category?: string }
  const drafts: Draft[] = [];

  rows.forEach((cells, idx) => {
    const rowNo = idx + 1;
    const date = parseDateLoose(cells[iDate] ?? "", opts.dateFormat ?? "auto");
    if (!date) {
      errors.push({ row: rowNo, reason: `Invalid date "${cells[iDate] ?? ""}"` });
      return;
    }

    let amount: number | null = null;
    let explicit = false;
    if (iDebit >= 0 || iCredit >= 0) {
      const d = iDebit >= 0 ? Math.abs(parseAmount(cells[iDebit] ?? "") ?? 0) : 0;
      const c = iCredit >= 0 ? Math.abs(parseAmount(cells[iCredit] ?? "") ?? 0) : 0;
      if (d || c) { amount = c - d; explicit = true; }
    }
    if (amount === null && iAmt >= 0) {
      const a = parseAmount(cells[iAmt] ?? "");
      if (a !== null) {
        amount = a;
        if (iType >= 0) {
          const t = (cells[iType] ?? "").trim();
          if (EXPENSE_WORDS.test(t)) { amount = -Math.abs(a); explicit = true; }
          else if (INCOME_WORDS.test(t)) { amount = Math.abs(a); explicit = true; }
        }
        if (a < 0) explicit = true;
      }
    }
    if (amount === null || amount === 0) {
      errors.push({ row: rowNo, reason: "Missing or zero amount" });
      return;
    }
    const cur = (iCur >= 0 ? cells[iCur] : "")?.trim().toUpperCase();
    drafts.push({
      row: rowNo,
      date,
      description: (iDesc >= 0 ? cells[iDesc] ?? "" : "").trim().slice(0, 200),
      amount,
      hasExplicitSign: explicit,
      currency: /^[A-Z]{3}$/.test(cur || "") ? (cur as string) : opts.defaultCurrency,
      category: iCat >= 0 ? (cells[iCat] ?? "").trim() || undefined : undefined,
    });
  });

  const convention = opts.signConvention ?? "auto";
  const anyNegative = drafts.some((d) => d.amount < 0);
  const assumedAllExpenses = convention === "auto" && !anyNegative && drafts.length > 0 && drafts.every((d) => !d.hasExplicitSign);

  const records: NormalizedRow[] = drafts.map((d) => {
    let amount = d.amount;
    if (!d.hasExplicitSign || convention !== "auto") {
      if (convention === "positiveIsExpense" || assumedAllExpenses) amount = -amount;
    }
    return { row: d.row, date: d.date, description: d.description, amount, currency: d.currency, category: d.category };
  });
  return { records, errors, assumedAllExpenses };
}
