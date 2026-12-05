import React, { useRef, useState } from "react";
import { Badge, Button, Card, ErrorNote, Field, Icon, Input, Select } from "@expense/ui";
import { api } from "../lib/api";
import { notifyDataChanged } from "../lib/hooks";
import { useRefData } from "../lib/refdata";
import { useToast } from "../lib/toast";
import { money } from "../lib/format";

const FIELDS = [
  ["date", "Date *"], ["description", "Description"], ["amount", "Amount"], ["debit", "Debit / withdrawal"], ["credit", "Credit / deposit"], ["type", "Type (Dr/Cr, Expense/Income)"], ["currency", "Currency"], ["category", "Category"],
];

function CsvImport() {
  const { accounts, currencies, base } = useRefData();
  const toast = useToast();
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [mapping, setMapping] = useState({});
  const [opts, setOpts] = useState({ dateFormat: "auto", signConvention: "auto", accountId: "", currency: "" });
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function choose(f) {
    if (!f) return;
    setFile(f); setPreview(null); setResult(null); setError(""); setBusy(true);
    const form = new FormData(); form.append("file", f);
    try {
      const p = await api("/import/csv/preview", { method: "POST", form });
      setPreview(p); setMapping(p.suggestedMapping || {});
    } catch (e) { setError(e.message); setFile(null); }
    finally { setBusy(false); }
  }

  async function run() {
    setBusy(true); setError("");
    const form = new FormData();
    form.append("file", file);
    form.append("mapping", JSON.stringify(Object.fromEntries(Object.entries(mapping).filter(([, v]) => v))));
    form.append("dateFormat", opts.dateFormat);
    form.append("signConvention", opts.signConvention);
    if (opts.accountId) form.append("accountId", opts.accountId);
    if (opts.currency) form.append("currency", opts.currency);
    try {
      const r = await api("/import/csv", { method: "POST", form });
      setResult(r); notifyDataChanged();
      toast(`Imported ${r.imported} transaction${r.imported === 1 ? "" : "s"}`, "good");
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  const ready = mapping.date && (mapping.amount || mapping.debit || mapping.credit);

  return (
    <div className="space-y-5">
      <div onClick={() => inputRef.current?.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); choose(e.dataTransfer.files?.[0]); }}
        className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-ink-900/20 bg-white px-6 py-10 text-center hover:border-pine">
        <Icon name="upload" size={28} className="text-ink-500" />
        <p className="font-display font-semibold">{file ? file.name : "Drop a bank CSV here, or click to browse"}</p>
        <p className="text-sm text-ink-500">Up to 5 MB / 5,000 rows. Columns are detected automatically. Re-importing the same file never creates duplicates.</p>
        <input ref={inputRef} type="file" accept=".csv,text/csv" aria-label="CSV file" className="hidden" onChange={(e) => choose(e.target.files?.[0])} />
      </div>
      <ErrorNote>{error}</ErrorNote>

      {preview && !result && (
        <>
          <Card title="1. Check the column mapping" action={<Badge>{preview.totalRows} rows</Badge>}>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {FIELDS.map(([key, label]) => (
                <Field key={key} label={label}>
                  <Select value={mapping[key] || ""} onChange={(e) => setMapping((m) => ({ ...m, [key]: e.target.value }))}>
                    <option value="">— none —</option>
                    {preview.headers.map((h) => <option key={h} value={h}>{h}</option>)}
                  </Select>
                </Field>
              ))}
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Date format"><Select value={opts.dateFormat} onChange={(e) => setOpts({ ...opts, dateFormat: e.target.value })}><option value="auto">Auto-detect (day first if unclear)</option><option value="DMY">DD/MM/YYYY</option><option value="MDY">MM/DD/YYYY</option><option value="YMD">YYYY-MM-DD</option></Select></Field>
              <Field label="Amount sign"><Select value={opts.signConvention} onChange={(e) => setOpts({ ...opts, signConvention: e.target.value })}><option value="auto">Auto (negative = expense)</option><option value="negativeIsExpense">Negative = expense</option><option value="positiveIsExpense">Positive = expense</option></Select></Field>
              <Field label="Account"><Select value={opts.accountId} onChange={(e) => setOpts({ ...opts, accountId: e.target.value })}><option value="">No account</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
              <Field label="Default currency"><Select value={opts.currency} onChange={(e) => setOpts({ ...opts, currency: e.target.value })}><option value="">{base} (base)</option>{currencies.map((c) => <option key={c}>{c}</option>)}</Select></Field>
            </div>
            {preview.preview?.assumedAllExpenses && <p className="mt-4 rounded-lg bg-marigold/20 px-3 py-2 text-sm text-[#8a5a00]">Every amount is positive with no type column, so they'll be imported as <strong>expenses</strong>. Change "Amount sign" if some are income.</p>}
          </Card>

          <Card title="2. Preview" flush>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-ink-900/5 text-xs uppercase text-ink-500"><tr>{preview.headers.map((h) => <th key={h} className="whitespace-nowrap px-4 py-2 font-semibold">{h}</th>)}</tr></thead>
                <tbody>{preview.sampleRows.map((r, i) => <tr key={i} className="border-t border-ink-900/5">{r.map((c, j) => <td key={j} className="whitespace-nowrap px-4 py-2">{c}</td>)}</tr>)}</tbody>
              </table>
            </div>
          </Card>
          <Button variant="accent" size="lg" loading={busy} disabled={!ready} onClick={run}>Import {preview.totalRows} rows</Button>
          {!ready && <p className="text-sm text-coral">Map the date column and an amount (or debit/credit) column to continue.</p>}
        </>
      )}

      {result && (
        <Card title="Import complete">
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div><dt className="text-xs text-ink-500">Imported</dt><dd className="num text-2xl font-bold text-pine">{result.imported}</dd></div>
            <div><dt className="text-xs text-ink-500">Duplicates skipped</dt><dd className="num text-2xl font-bold">{result.duplicates}</dd></div>
            <div><dt className="text-xs text-ink-500">Failed rows</dt><dd className={`num text-2xl font-bold ${result.failed ? "text-coral" : ""}`}>{result.failed}</dd></div>
            <div><dt className="text-xs text-ink-500">Auto-categorised</dt><dd className="num text-2xl font-bold">{result.autoCategorized}</dd></div>
          </dl>
          {result.errors.length > 0 && (
            <ul className="mt-4 max-h-40 space-y-1 overflow-y-auto rounded-lg bg-coral/5 p-3 text-sm text-coral">
              {result.errors.map((e, i) => <li key={i}>Row {e.row}: {e.reason}</li>)}
            </ul>
          )}
          <Button className="mt-4" variant="soft" onClick={() => { setFile(null); setPreview(null); setResult(null); }}>Import another file</Button>
        </Card>
      )}
    </div>
  );
}

function ReceiptScan() {
  const { categories, currencies, base } = useRefData();
  const toast = useToast();
  const [res, setRes] = useState(null);
  const [form, setForm] = useState({ description: "", amount: "", currency: base, categoryId: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function scan(f) {
    if (!f) return;
    setBusy(true); setError(""); setRes(null);
    const fd = new FormData(); fd.append("image", f);
    try {
      const r = await api("/import/ocr", { method: "POST", form: fd });
      setRes(r);
      setForm({ description: r.parsed.merchant || "", amount: String(r.parsed.total || ""), currency: r.parsed.currency || base, categoryId: r.parsed.categoryId || "" });
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  async function save() {
    setBusy(true); setError("");
    try {
      await api("/transactions", { method: "POST", body: { amount: Number(form.amount), currency: form.currency, description: form.description, categoryId: form.categoryId || undefined, type: "EXPENSE", source: "ocr" } });
      toast("Receipt saved as an expense", "good"); notifyDataChanged(); setRes(null);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  return (
    <div className="space-y-5">
      <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-ink-900/20 bg-white px-6 py-10 text-center hover:border-pine">
        <Icon name="receipt" size={28} className="text-ink-500" />
        <span className="font-display font-semibold">Snap or upload a receipt</span>
        <span className="text-sm text-ink-500">PNG, JPG, WebP or PDF up to 8 MB. On a phone this opens the camera.</span>
        <input type="file" accept="image/*,application/pdf" capture="environment" aria-label="Receipt image" className="hidden" onChange={(e) => scan(e.target.files?.[0])} />
      </label>
      <ErrorNote>{error}</ErrorNote>
      {res && (
        <Card title="Review and save">
          <p className="mb-3 text-xs text-ink-500">OCR provider is a demo stub. Plug a real provider into <code>apps/api/src/lib/receipt.ts</code>.</p>
          <ul className="mb-4 rounded-lg bg-ink-900/5 p-3 font-mono text-xs">{res.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Merchant / description"><Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
            <div className="grid grid-cols-3 gap-2">
              <Field label="Total" className="col-span-2"><Input type="number" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
              <Field label="Currency"><Select value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })}>{currencies.map((c) => <option key={c}>{c}</option>)}</Select></Field>
            </div>
            <Field label="Category"><Select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}><option value="">Auto-detect</option>{categories.filter((c) => c.type === "EXPENSE").map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}</Select></Field>
          </div>
          <p className="mt-3 text-sm text-ink-500">Tax detected: {money(res.parsed.tax, form.currency)}</p>
          <Button className="mt-4" variant="accent" loading={busy} onClick={save}>Save expense</Button>
        </Card>
      )}
    </div>
  );
}

export default function Import() {
  const [tab, setTab] = useState("csv");
  return (
    <div className="space-y-5">
      <div><h1 className="font-display text-2xl font-bold">Import</h1><p className="text-sm text-ink-500">Bring in a bank statement or scan a receipt.</p></div>
      <div role="tablist" className="inline-flex rounded-lg bg-ink-900/5 p-1">
        {[["csv", "Bank CSV"], ["ocr", "Receipt (OCR)"]].map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`rounded-md px-4 py-1.5 text-sm font-medium ${tab === k ? "bg-white shadow-sm" : "text-ink-500"}`}>{l}</button>)}
      </div>
      {tab === "csv" ? <CsvImport /> : <ReceiptScan />}
    </div>
  );
}
