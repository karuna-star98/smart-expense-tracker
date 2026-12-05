import React, { useState } from "react";
import { Badge, Button, Card, Empty, ErrorNote, Field, Icon, Input, Modal, Select, Spinner } from "@expense/ui";
import { api, fieldErrors } from "../lib/api";
import { notifyDataChanged, useFetch } from "../lib/hooks";
import { useRefData } from "../lib/refdata";
import { useToast } from "../lib/toast";
import { dateLong, money, todayISO } from "../lib/format";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function parseToUi(pattern = "monthly:1") {
  if (pattern === "daily") return { kind: "daily" };
  let m = pattern.match(/^weekly:(\d)$/); if (m) return { kind: "weekly", day: m[1] };
  m = pattern.match(/^monthly:(\d+)$/); if (m) return { kind: "monthly", day: m[1] };
  m = pattern.match(/^yearly:(\d+)-(\d+)$/); if (m) return { kind: "yearly", month: m[1], day: m[2] };
  return { kind: "custom", cron: pattern };
}
function uiToPattern(u) {
  switch (u.kind) {
    case "daily": return "daily";
    case "weekly": return `weekly:${u.day || 1}`;
    case "monthly": return `monthly:${u.day || 1}`;
    case "yearly": return `yearly:${u.month || 1}-${u.day || 1}`;
    default: return (u.cron || "").trim();
  }
}
export const describePattern = (p) => {
  const u = parseToUi(p);
  if (u.kind === "daily") return "Every day";
  if (u.kind === "weekly") return `Every ${WEEKDAYS[u.day]}`;
  if (u.kind === "monthly") return `Monthly on day ${u.day}`;
  if (u.kind === "yearly") return `Yearly on ${u.day}/${u.month}`;
  return `Cron: ${u.cron}`;
};

function RuleForm({ initial, onDone }) {
  const { categories, accounts, currencies, base } = useRefData();
  const toast = useToast();
  const [type, setType] = useState(initial?.type || "EXPENSE");
  const [ui, setUi] = useState(parseToUi(initial?.pattern));
  const [v, setV] = useState({ amount: initial ? String(initial.amount) : "", currency: initial?.currency || base, categoryId: initial?.categoryId || "", accountId: initial?.accountId || "", description: initial?.description || "", startDate: todayISO() });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e.target.value }));
  const setU = (k) => (e) => setUi((x) => ({ ...x, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setErrors({}); setError("");
    const body = { pattern: uiToPattern(ui), type, amount: Number(v.amount), currency: v.currency, categoryId: v.categoryId || null, accountId: v.accountId || null, description: v.description || undefined, ...(initial ? {} : { startDate: v.startDate }) };
    try {
      if (initial) await api(`/recurring/${initial.id}`, { method: "PATCH", body });
      else await api("/recurring", { method: "POST", body });
      toast("Recurring rule saved", "good"); notifyDataChanged(); onDone();
    } catch (err) { const fe = fieldErrors(err); setErrors(fe); setError(Object.keys(fe).length ? "" : err.message); }
    finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      <div className="grid grid-cols-2 gap-1 rounded-lg bg-ink-900/5 p-1" role="tablist">
        {["EXPENSE", "INCOME"].map((t) => <button key={t} type="button" role="tab" aria-selected={type === t} onClick={() => { setType(t); setV((x) => ({ ...x, categoryId: "" })); }} className={`rounded-md py-1.5 text-sm font-medium ${type === t ? "bg-white shadow-sm" : "text-ink-500"}`}>{t === "EXPENSE" ? "Bill / expense" : "Income"}</button>)}
      </div>
      <Field label="Description"><Input value={v.description} onChange={set("description")} placeholder="e.g. House rent" /></Field>
      <div className="grid grid-cols-3 gap-2">
        <Field label="Amount" error={errors.amount} className="col-span-2"><Input type="number" min="0" step="0.01" value={v.amount} onChange={set("amount")} /></Field>
        <Field label="Currency"><Select value={v.currency} onChange={set("currency")}>{currencies.map((c) => <option key={c}>{c}</option>)}</Select></Field>
      </div>
      <Field label="Repeats" error={errors.pattern}>
        <Select value={ui.kind} onChange={(e) => setUi(parseToUi(e.target.value === "daily" ? "daily" : e.target.value === "weekly" ? "weekly:1" : e.target.value === "monthly" ? "monthly:1" : e.target.value === "yearly" ? "yearly:1-1" : "0 9 1 * *"))}>
          <option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option><option value="custom">Custom (cron)</option>
        </Select>
      </Field>
      {ui.kind === "weekly" && <Field label="On"><Select value={ui.day} onChange={setU("day")}>{WEEKDAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</Select></Field>}
      {ui.kind === "monthly" && <Field label="Day of month" hint="Day 29-31 uses the last day of shorter months"><Input type="number" min="1" max="31" value={ui.day} onChange={setU("day")} /></Field>}
      {ui.kind === "yearly" && <div className="grid grid-cols-2 gap-2"><Field label="Month"><Input type="number" min="1" max="12" value={ui.month} onChange={setU("month")} /></Field><Field label="Day"><Input type="number" min="1" max="31" value={ui.day} onChange={setU("day")} /></Field></div>}
      {ui.kind === "custom" && <Field label="Cron (min hour day month weekday)" hint='Example: "0 9 1 * *" = 09:00 on the 1st of each month'><Input value={ui.cron} onChange={setU("cron")} className="font-mono" /></Field>}
      <div className="grid grid-cols-2 gap-2">
        <Field label="Category"><Select value={v.categoryId} onChange={set("categoryId")}><option value="">None</option>{categories.filter((c) => c.type === type).map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}</Select></Field>
        <Field label="Account"><Select value={v.accountId} onChange={set("accountId")}><option value="">None</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
      </div>
      {!initial && <Field label="Start from" hint="Earlier dates are back-filled automatically"><Input type="date" value={v.startDate} onChange={set("startDate")} /></Field>}
      <ErrorNote>{error}</ErrorNote>
      <Button type="submit" variant="accent" loading={busy} className="w-full">{initial ? "Save rule" : "Create rule"}</Button>
    </form>
  );
}

export default function Recurring() {
  const { data, loading } = useFetch("/recurring");
  const toast = useToast();
  const [modal, setModal] = useState(null);

  const toggle = async (r) => { try { await api(`/recurring/${r.id}`, { method: "PATCH", body: { active: !r.active } }); notifyDataChanged(); } catch (e) { toast(e.message, "bad"); } };
  const remove = async (r) => {
    if (!window.confirm(`Delete "${r.description || "this rule"}"? Past transactions stay.`)) return;
    try { await api(`/recurring/${r.id}`, { method: "DELETE" }); notifyDataChanged(); } catch (e) { toast(e.message, "bad"); }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between">
        <div><h1 className="font-display text-2xl font-bold">Recurring</h1><p className="text-sm text-ink-500">Rent, salary, subscriptions. Posted automatically by the background worker.</p></div>
        <Button variant="accent" onClick={() => setModal({})}><Icon name="plus" size={16} /> New rule</Button>
      </div>
      <Card flush>
        {loading && !data ? <div className="p-5"><Spinner /></div> : data?.length ? (
          <ul className="divide-y divide-ink-900/5">
            {data.map((r) => (
              <li key={r.id} className={`flex flex-wrap items-center gap-3 px-5 py-4 ${r.active ? "" : "opacity-55"}`}>
                <span className="text-2xl" aria-hidden="true">{r.category?.icon || "🔁"}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{r.description || r.category?.name || "Recurring"} {!r.active && <Badge>paused</Badge>}</p>
                  <p className="text-xs text-ink-500">{describePattern(r.pattern)}{r.active && r.upcoming?.[0] ? ` · next ${dateLong(r.upcoming[0])}` : ""}</p>
                </div>
                <p className={`num font-semibold ${r.type === "INCOME" ? "text-pine" : ""}`}>{money(r.type === "INCOME" ? r.amount : -r.amount, r.currency, { sign: r.type === "INCOME" })}</p>
                <div className="flex gap-1">
                  <Button size="sm" variant="soft" onClick={() => toggle(r)}>{r.active ? "Pause" : "Resume"}</Button>
                  <button aria-label="Edit rule" onClick={() => setModal({ initial: r })} className="rounded-md p-2 text-ink-500 hover:bg-ink-900/5"><Icon name="edit" size={16} /></button>
                  <button aria-label="Delete rule" onClick={() => remove(r)} className="rounded-md p-2 text-coral hover:bg-coral/10"><Icon name="trash" size={16} /></button>
                </div>
              </li>
            ))}
          </ul>
        ) : <Empty icon="repeat" title="No recurring rules" hint="Add rent, salary or subscriptions once and never log them again." />}
      </Card>
      <Modal open={!!modal} onClose={() => setModal(null)} title={modal?.initial ? "Edit recurring rule" : "New recurring rule"}>
        {modal && <RuleForm initial={modal.initial} onDone={() => setModal(null)} />}
      </Modal>
    </div>
  );
}
