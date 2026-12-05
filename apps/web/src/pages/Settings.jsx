import React, { useState } from "react";
import { Badge, Button, Card, ErrorNote, Field, Icon, Input, Modal, Select } from "@expense/ui";
import { api, download, fieldErrors } from "../lib/api";
import { useAuth } from "../lib/auth";
import { notifyDataChanged } from "../lib/hooks";
import { useRefData } from "../lib/refdata";
import { useToast } from "../lib/toast";
import { money } from "../lib/format";

const refresh = () => { window.dispatchEvent(new Event("ref:changed")); notifyDataChanged(); };

function Profile() {
  const { user, updateProfile } = useAuth();
  const { currencies } = useRefData();
  const toast = useToast();
  const [name, setName] = useState(user.name || "");
  const [currency, setCurrency] = useState(user.currency);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(e) {
    e.preventDefault();
    if (currency !== user.currency && !window.confirm(`Switch base currency to ${currency}? Historical amounts will be re-expressed at current rates.`)) return;
    setBusy(true); setError("");
    try { await updateProfile({ name: name || undefined, currency }); toast("Profile updated", "good"); refresh(); } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return (
    <Card title="Profile">
      <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
        <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Base currency" hint="Reports and budgets are shown in this currency"><Select value={currency} onChange={(e) => setCurrency(e.target.value)}>{currencies.map((c) => <option key={c}>{c}</option>)}</Select></Field>
        <div className="sm:col-span-2"><ErrorNote>{error}</ErrorNote></div>
        <div><Button type="submit" variant="primary" loading={busy}>Save profile</Button></div>
      </form>
    </Card>
  );
}

function CategoryForm({ initial, onDone }) {
  const toast = useToast();
  const [v, setV] = useState({ name: initial?.name || "", type: initial?.type || "EXPENSE", icon: initial?.icon || "", color: initial?.color || "#0E7C66" });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  async function submit(e) {
    e.preventDefault(); setErrors({}); setError("");
    const body = { name: v.name, type: v.type, icon: v.icon || null, color: v.color };
    try {
      if (initial) await api(`/categories/${initial.id}`, { method: "PATCH", body }); else await api("/categories", { method: "POST", body });
      toast("Category saved", "good"); refresh(); onDone();
    } catch (err) { const fe = fieldErrors(err); setErrors(fe); setError(Object.keys(fe).length ? "" : err.message); }
  }
  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      <Field label="Name" error={errors.name}><Input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
      <div className="grid grid-cols-3 gap-2">
        <Field label="Type"><Select value={v.type} disabled={!!initial} onChange={(e) => setV({ ...v, type: e.target.value })}><option value="EXPENSE">Expense</option><option value="INCOME">Income</option></Select></Field>
        <Field label="Emoji"><Input maxLength={4} value={v.icon} onChange={(e) => setV({ ...v, icon: e.target.value })} placeholder="🍜" /></Field>
        <Field label="Colour" error={errors.color}><Input type="color" value={v.color} onChange={(e) => setV({ ...v, color: e.target.value })} className="h-[42px] p-1" /></Field>
      </div>
      <ErrorNote>{error}</ErrorNote>
      <Button type="submit" variant="accent" className="w-full">{initial ? "Save category" : "Add category"}</Button>
    </form>
  );
}

function Categories() {
  const { categories } = useRefData();
  const toast = useToast();
  const [modal, setModal] = useState(null);
  const remove = async (c) => {
    if (!window.confirm(`Delete "${c.name}"? Its transactions become uncategorised and its budgets are removed.`)) return;
    try { await api(`/categories/${c.id}`, { method: "DELETE" }); refresh(); } catch (e) { toast(e.message, "bad"); }
  };
  return (
    <Card title="Categories" action={<Button size="sm" variant="soft" onClick={() => setModal({})}><Icon name="plus" size={14} /> Add</Button>}>
      {["EXPENSE", "INCOME"].map((t) => (
        <div key={t} className="mb-4 last:mb-0">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-500">{t === "EXPENSE" ? "Expense" : "Income"}</p>
          <div className="flex flex-wrap gap-2">
            {categories.filter((c) => c.type === t).map((c) => (
              <span key={c.id} className="group inline-flex items-center gap-1.5 rounded-full border border-ink-900/10 py-1 pl-3 pr-1.5 text-sm" style={{ background: `${c.color || "#8D99AE"}18` }}>
                {c.icon} {c.name}
                <button aria-label={`Edit ${c.name}`} onClick={() => setModal({ initial: c })} className="rounded-full p-1 text-ink-500 hover:bg-white"><Icon name="edit" size={12} /></button>
                <button aria-label={`Delete ${c.name}`} onClick={() => remove(c)} className="rounded-full p-1 text-coral hover:bg-white"><Icon name="x" size={12} /></button>
              </span>
            ))}
          </div>
        </div>
      ))}
      <Modal open={!!modal} onClose={() => setModal(null)} title={modal?.initial ? "Edit category" : "New category"}>{modal && <CategoryForm initial={modal.initial} onDone={() => setModal(null)} />}</Modal>
    </Card>
  );
}

function AccountForm({ initial, onDone }) {
  const { currencies, base } = useRefData();
  const toast = useToast();
  const [v, setV] = useState({ name: initial?.name || "", type: initial?.type || "BANK", currency: initial?.currency || base, openingBalance: String(initial?.openingBalance ?? 0) });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  async function submit(e) {
    e.preventDefault(); setErrors({}); setError("");
    const body = { name: v.name, type: v.type, currency: v.currency, openingBalance: Number(v.openingBalance) || 0 };
    try {
      if (initial) await api(`/accounts/${initial.id}`, { method: "PATCH", body }); else await api("/accounts", { method: "POST", body });
      toast("Account saved", "good"); refresh(); onDone();
    } catch (err) { const fe = fieldErrors(err); setErrors(fe); setError(Object.keys(fe).length ? "" : err.message); }
  }
  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      <Field label="Name" error={errors.name}><Input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} placeholder="e.g. HDFC Savings" /></Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Type"><Select value={v.type} onChange={(e) => setV({ ...v, type: e.target.value })}><option value="CASH">Cash</option><option value="BANK">Bank</option><option value="CARD">Card</option><option value="WALLET">Wallet</option></Select></Field>
        <Field label="Currency"><Select value={v.currency} onChange={(e) => setV({ ...v, currency: e.target.value })}>{currencies.map((c) => <option key={c}>{c}</option>)}</Select></Field>
      </div>
      <Field label="Opening balance"><Input type="number" step="0.01" value={v.openingBalance} onChange={(e) => setV({ ...v, openingBalance: e.target.value })} /></Field>
      <ErrorNote>{error}</ErrorNote>
      <Button type="submit" variant="accent" className="w-full">{initial ? "Save account" : "Add account"}</Button>
    </form>
  );
}

function Accounts() {
  const { accounts, netWorth, base } = useRefData();
  const toast = useToast();
  const [modal, setModal] = useState(null);
  const remove = async (a) => {
    if (!window.confirm(`Delete "${a.name}"? Transactions stay but lose the account link.`)) return;
    try { await api(`/accounts/${a.id}`, { method: "DELETE" }); refresh(); } catch (e) { toast(e.message, "bad"); }
  };
  return (
    <Card title="Accounts" action={<Button size="sm" variant="soft" onClick={() => setModal({})}><Icon name="plus" size={14} /> Add</Button>}>
      {netWorth !== undefined && <p className="mb-3 text-sm text-ink-500">Net balance across accounts: <strong className="num text-ink-900">{money(netWorth, base)}</strong></p>}
      <ul className="divide-y divide-ink-900/5">
        {accounts.map((a) => (
          <li key={a.id} className="flex items-center gap-3 py-3">
            <Icon name="wallet" className="text-ink-500" />
            <div className="flex-1"><p className="text-sm font-medium">{a.name} <Badge>{a.type.toLowerCase()}</Badge></p><p className="text-xs text-ink-500">{a.currency}</p></div>
            <p className="num text-sm font-semibold">{money(a.balance, base)}</p>
            <button aria-label={`Edit ${a.name}`} onClick={() => setModal({ initial: a })} className="rounded-md p-1.5 text-ink-500 hover:bg-ink-900/5"><Icon name="edit" size={16} /></button>
            <button aria-label={`Delete ${a.name}`} onClick={() => remove(a)} className="rounded-md p-1.5 text-coral hover:bg-coral/10"><Icon name="trash" size={16} /></button>
          </li>
        ))}
      </ul>
      <Modal open={!!modal} onClose={() => setModal(null)} title={modal?.initial ? "Edit account" : "New account"}>{modal && <AccountForm initial={modal.initial} onDone={() => setModal(null)} />}</Modal>
    </Card>
  );
}

function Security() {
  const { logout } = useAuth();
  const toast = useToast();
  const [v, setV] = useState({ currentPassword: "", newPassword: "" });
  const [error, setError] = useState("");
  async function submit(e) {
    e.preventDefault(); setError("");
    try { await api("/auth/change-password", { method: "POST", body: v }); toast("Password changed", "good"); setV({ currentPassword: "", newPassword: "" }); }
    catch (err) { setError(Object.values(fieldErrors(err))[0] || err.message); }
  }
  return (
    <Card title="Security & data">
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <Field label="Current password"><Input type="password" autoComplete="current-password" value={v.currentPassword} onChange={(e) => setV({ ...v, currentPassword: e.target.value })} /></Field>
        <Field label="New password" hint="At least 8 characters"><Input type="password" autoComplete="new-password" value={v.newPassword} onChange={(e) => setV({ ...v, newPassword: e.target.value })} /></Field>
        <div className="sm:col-span-2"><ErrorNote>{error}</ErrorNote></div>
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <Button type="submit" variant="primary">Change password</Button>
          <Button variant="soft" onClick={() => download("/transactions/export", "transactions.csv").catch((e) => toast(e.message, "bad"))}><Icon name="download" size={16} /> Export all transactions</Button>
          <Button variant="danger" onClick={logout}><Icon name="logout" size={16} /> Sign out</Button>
        </div>
      </form>
    </Card>
  );
}

export default function Settings() {
  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold">Settings</h1>
      <Profile />
      <Accounts />
      <Categories />
      <Security />
    </div>
  );
}
