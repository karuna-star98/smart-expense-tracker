/**
 * Auto-categorisation: keyword rules first, then a per-user Naive Bayes model trained on the
 * user's own history as an ML fallback.
 */

export interface Rule { kw: string[]; cat: string; type?: "EXPENSE" | "INCOME" }

export const RULES: Rule[] = [
  { kw: ["uber", "ola", "rapido", "metro", "irctc", "petrol", "diesel", "fuel", "fastag", "parking"], cat: "Transport" },
  { kw: ["zomato", "swiggy", "cafe", "café", "restaurant", "starbucks", "dominos", "mcdonald", "kfc", "pizza", "biryani", "dining"], cat: "Food" },
  { kw: ["bigbasket", "blinkit", "zepto", "grocery", "groceries", "dmart", "supermarket", "instamart"], cat: "Groceries" },
  { kw: ["amazon", "flipkart", "myntra", "ajio", "nykaa", "meesho"], cat: "Shopping" },
  { kw: ["rent", "landlord", "maintenance", "society"], cat: "Housing" },
  { kw: ["electricity", "bescom", "water bill", "broadband", "airtel", "jio", "recharge", "wifi", "gas bill", "postpaid"], cat: "Utilities" },
  { kw: ["netflix", "spotify", "hotstar", "prime video", "bookmyshow", "youtube", "cinema", "movie"], cat: "Entertainment" },
  { kw: ["pharmacy", "apollo", "medplus", "hospital", "clinic", "1mg", "doctor", "diagnostic"], cat: "Health" },
  { kw: ["udemy", "coursera", "tuition", "school fee", "college", "course", "byju"], cat: "Education" },
  { kw: ["salary", "payroll", "stipend"], cat: "Salary", type: "INCOME" },
  { kw: ["interest", "dividend", "cashback"], cat: "Interest", type: "INCOME" },
];

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function matches(d: string, kw: string): boolean {
  if (kw.length > 4) return d.includes(kw);
  return new RegExp(`(^|[^a-z0-9])${escapeRe(kw)}([^a-z0-9]|$)`).test(d); // short keywords must be whole words ("ola" != "cola")
}

export function suggestRule(desc: string): Rule | null {
  const d = (desc || "").toLowerCase();
  for (const r of RULES) if (r.kw.some((k) => matches(d, k))) return r;
  return null;
}

/** Spec-compatible helper: returns a category name or null (ML fallback lives in NaiveBayes). */
export function suggestCategory(desc: string): string | null {
  return suggestRule(desc)?.cat ?? null;
}

/* ---------------------------- Naive Bayes fallback ---------------------------- */

const STOP = new Set(["upi", "payment", "paid", "txn", "ref", "pos", "neft", "imps", "the", "and", "for", "from", "to", "via", "debit", "credit", "card", "bank", "transfer", "purchase"]);

export function tokenize(text: string): string[] {
  return (text || "")
    .toLowerCase()
    .replace(/[^a-z\u00C0-\u024F\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !STOP.has(t));
}

export class NaiveBayes {
  private docs = new Map<string, number>();
  private tokens = new Map<string, Map<string, number>>();
  private totals = new Map<string, number>();
  private vocab = new Set<string>();
  private n = 0;

  get size() { return this.n; }

  train(text: string, label: string) {
    const toks = tokenize(text);
    if (!toks.length) return;
    this.n++;
    this.docs.set(label, (this.docs.get(label) ?? 0) + 1);
    const m = this.tokens.get(label) ?? new Map<string, number>();
    for (const t of toks) {
      m.set(t, (m.get(t) ?? 0) + 1);
      this.totals.set(label, (this.totals.get(label) ?? 0) + 1);
      this.vocab.add(t);
    }
    this.tokens.set(label, m);
  }

  predict(text: string, minConfidence = 0.6, minDocs = 8): { label: string; confidence: number } | null {
    if (this.n < minDocs) return null;
    const toks = tokenize(text).filter((t) => this.vocab.has(t));
    if (!toks.length) return null;
    const V = this.vocab.size;
    const scores: Array<[string, number]> = [];
    for (const [label, count] of this.docs) {
      let lp = Math.log(count / this.n);
      const m = this.tokens.get(label)!;
      const total = this.totals.get(label) ?? 0;
      for (const t of toks) lp += Math.log(((m.get(t) ?? 0) + 1) / (total + V));
      scores.push([label, lp]);
    }
    const max = Math.max(...scores.map((s) => s[1]));
    const exps = scores.map(([l, s]) => [l, Math.exp(s - max)] as const);
    const sum = exps.reduce((a, [, e]) => a + e, 0);
    const [label, e] = exps.sort((a, b) => b[1] - a[1])[0];
    const confidence = e / sum;
    return confidence >= minConfidence ? { label, confidence } : null;
  }
}
