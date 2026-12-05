import React, { useState } from "react";
import { Button, Card, Empty, ErrorNote, Field, Icon, Input, Modal, Select, Spinner } from "@expense/ui";
import { api, fieldErrors } from "../lib/api";
import { notifyDataChanged, useFetch } from "../lib/hooks";
import { useAuth } from "../lib/auth";
import { useRefData } from "../lib/refdata";
import { useToast } from "../lib/toast";
import BudgetRow from "../components/BudgetRow";

function BudgetForm({ initial, onDone }) {
  const { categories, currencies, base } = useRefData();
  const toast = useToast();
  const [v, setV] = useState({ categoryId: initial?.categoryId || "", period: initial?.period || "monthly", amount: initial ? String(initial.amount) : "", currency: initial?.currency || base, alertAt: String(initial?.alertAt ?? 80) });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setErrors({}); setError("");
    const body = { categoryId: v.categoryId || null, period: v.period, amount: Number(v.amount), currency: v.currency, alertAt: Number(v.alertAt) };
    try {
      if (initial) await api(`/budgets/${initial.id}`, { method: "PATCH", body });
      else await api("/budgets", { method: "POST", body });
      toast("Budget saved", "good"); notifyDataChanged(); onDone();
    } catch (err) {
      const fe = fieldErrors(err); setErrors(fe); setError(Object.keys(fe).length ? "" : err.message);
    } finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      <Field label="Applies to" error={errors.categoryId}>
        <Select value={v.categoryId} onChange={set("categoryId")}>
          <option value="">🎯 All spending (overall)</option>
          {categories.filter((c) => c.type === "EXPENSE").map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
        </Select>
      </Field>
      <div className="grid grid-cols-3 gap-2">
        <Field label="Limit" error={errors.amount} className="col-span-2"><Input type="number" min="0" step="0.01" inputMode="decimal" value={v.amount} onChange={set("amount")} /></Field>
        <Field label="Currency"><Select value={v.currency} onChange={set("currency")}>{currencies.map((c) => <option key={c}>{c}</option>)}</Select></Field>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Period"><Select value={v.period} onChange={set("period")}><option value="monthly">Monthly</option><option value="weekly">Weekly</option></Select></Field>
        <Field label="Warn at (%)" error={errors.alertAt}><Input type="number" min="1" max="99" value={v.alertAt} onChange={set("alertAt")} /></Field>
      </div>
      <ErrorNote>{error}</ErrorNote>
      <Button type="submit" variant="accent" loading={busy} className="w-full">{initial ? "Save budget" : "Create budget"}</Button>
    </form>
  );
}

export default function Budgets() {
  const { user } = useAuth();
  const toast = useToast();
  const { data, loading } = useFetch("/budgets");
  const [modal, setModal] = useState(null); // {initial?}

  async function remove(b) {
    if (!window.confirm(`Delete the ${b.categoryName} budget?`)) return;
    try { await api(`/budgets/${b.id}`, { method: "DELETE" }); notifyDataChanged(); } catch (e) { toast(e.message, "bad"); }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between">
        <div><h1 className="font-display text-2xl font-bold">Budgets</h1><p className="text-sm text-ink-500">You'll get a notification when a budget reaches its warning level and again when it's exceeded.</p></div>
        <Button variant="accent" onClick={() => setModal({})}><Icon name="plus" size={16} /> New budget</Button>
      </div>
      <Card>
        {loading && !data ? <Spinner /> : data?.items.length ? (
          <div className="space-y-6">
            {data.items.map((b) => (
              <BudgetRow key={b.id} b={b} base={user.currency} actions={
                <div className="flex gap-1">
                  <button aria-label={`Edit ${b.categoryName} budget`} onClick={() => setModal({ initial: b })} className="rounded-md p-1.5 text-ink-500 hover:bg-ink-900/5"><Icon name="edit" size={16} /></button>
                  <button aria-label={`Delete ${b.categoryName} budget`} onClick={() => remove(b)} className="rounded-md p-1.5 text-coral hover:bg-coral/10"><Icon name="trash" size={16} /></button>
                </div>
              } />
            ))}
          </div>
        ) : <Empty icon="target" title="No budgets yet" hint="Start with an overall monthly budget, then add category budgets for the areas you want to watch." />}
      </Card>
      <Modal open={!!modal} onClose={() => setModal(null)} title={modal?.initial ? "Edit budget" : "New budget"}>
        {modal && <BudgetForm initial={modal.initial} onDone={() => setModal(null)} />}
      </Modal>
    </div>
  );
}
