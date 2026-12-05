import React, { useEffect, useMemo, useState } from "react";
import { Button, ErrorNote, Field, Input, Select } from "@expense/ui";
import { api, fieldErrors } from "../lib/api";
import { useDebounced, notifyDataChanged, useOnline } from "../lib/hooks";
import { enqueue } from "../lib/offlineQueue";
import { useRefData } from "../lib/refdata";
import { useToast } from "../lib/toast";
import { todayISO } from "../lib/format";

/** Add / edit a transaction. Works offline (queued) and suggests a category while you type. */
export default function TransactionForm({ initial, onSaved, compact = false }) {
  const editing = !!initial?.id;
  const { categories, accounts, currencies, base } = useRefData();
  const online = useOnline();
  const toast = useToast();

  const [type, setType] = useState(initial?.type || "EXPENSE");
  const [amount, setAmount] = useState(initial ? String(Math.abs(initial.amount)) : "");
  const [currency, setCurrency] = useState(initial?.currency || base);
  const [description, setDescription] = useState(initial?.description || "");
  const [categoryId, setCategoryId] = useState(initial?.categoryId || "");
  const [accountId, setAccountId] = useState(initial?.accountId || "");
  const [date, setDate] = useState(initial ? initial.date.slice(0, 10) : todayISO());
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [suggestion, setSuggestion] = useState(null);

  useEffect(() => { if (!initial) setCurrency(base); }, [base, initial]);

  const debounced = useDebounced(description, 400);
  useEffect(() => {
    let cancelled = false;
    if (categoryId || debounced.trim().length < 3 || !online) { setSuggestion(null); return; }
    api("/transactions/suggest-category", { query: { description: debounced, type } })
      .then((r) => !cancelled && setSuggestion(r.suggestion))
      .catch(() => !cancelled && setSuggestion(null));
    return () => { cancelled = true; };
  }, [debounced, categoryId, type, online]);

  const cats = useMemo(() => categories.filter((c) => c.type === type), [categories, type]);

  async function submit(e) {
    e.preventDefault();
    setErrors({}); setFormError("");
    const n = Number(amount);
    if (!n || n <= 0) return setErrors({ amount: "Enter an amount greater than 0" });
    const body = { amount: n, currency, description: description.trim() || undefined, type, date, accountId: accountId || (editing ? null : undefined), categoryId: categoryId || (editing ? null : undefined) };
    setSaving(true);
    try {
      if (editing) {
        await api(`/transactions/${initial.id}`, { method: "PATCH", body });
        toast("Transaction updated", "good");
      } else if (!online) {
        enqueue({ path: "/transactions", method: "POST", body });
        toast("Saved offline. It will sync when you're back online.", "info");
      } else {
        const t = await api("/transactions", { method: "POST", body });
        toast(t.autoCategorized && t.category ? `Added to ${t.category.name} (auto)` : "Transaction added", "good");
      }
      if (!editing) { setAmount(""); setDescription(""); setCategoryId(""); setSuggestion(null); }
      notifyDataChanged();
      onSaved?.();
    } catch (err) {
      setErrors(fieldErrors(err));
      setFormError(Object.keys(fieldErrors(err)).length ? "" : err.message);
    } finally { setSaving(false); }
  }

  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      <div role="tablist" aria-label="Transaction type" className="grid grid-cols-2 gap-1 rounded-lg bg-ink-900/5 p-1">
        {["EXPENSE", "INCOME"].map((t) => (
          <button key={t} type="button" role="tab" aria-selected={type === t} onClick={() => { setType(t); setCategoryId(""); }}
            className={`rounded-md py-1.5 text-sm font-medium transition ${type === t ? (t === "EXPENSE" ? "bg-white text-coral shadow-sm" : "bg-white text-pine shadow-sm") : "text-ink-500"}`}>
            {t === "EXPENSE" ? "Expense" : "Income"}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-2">
        <Field label="Amount" error={errors.amount} className="col-span-2">
          <Input inputMode="decimal" type="number" step="0.01" min="0" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="Currency">
          <Select value={currency} onChange={(e) => setCurrency(e.target.value)}>
            {currencies.map((c) => <option key={c}>{c}</option>)}
          </Select>
        </Field>
      </div>

      <Field label="Description" error={errors.description}>
        <Input placeholder="e.g. Zomato dinner" maxLength={200} value={description} onChange={(e) => setDescription(e.target.value)} />
      </Field>

      <div className={compact ? "space-y-3" : "grid grid-cols-2 gap-2"}>
        <Field label="Category" hint={!categoryId && suggestion ? undefined : !categoryId ? "Leave on Auto to detect it from the description" : undefined}>
          <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Auto-detect</option>
            {cats.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
          </Select>
        </Field>
        <Field label="Date" error={errors.date}>
          <Input type="date" value={date} max="2100-01-01" onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>
      {!categoryId && suggestion && (
        <button type="button" onClick={() => setCategoryId(suggestion.categoryId)} className="flex w-full items-center justify-between rounded-lg bg-pine/10 px-3 py-2 text-left text-sm text-pine-dark">
          <span>Looks like <strong>{suggestion.categoryName}</strong> <span className="text-xs opacity-70">({suggestion.source === "ml" ? "learned from your history" : "rule match"})</span></span>
          <span className="text-xs font-semibold">Use</span>
        </button>
      )}

      <Field label="Account">
        <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
          <option value="">No account</option>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </Select>
      </Field>

      <ErrorNote>{formError}</ErrorNote>
      <Button type="submit" variant="accent" loading={saving} className="w-full">
        {editing ? "Save changes" : online ? "Add transaction" : "Save offline"}
      </Button>
    </form>
  );
}
