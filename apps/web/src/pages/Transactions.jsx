import React, { useState } from "react";
import { Button, Card, Empty, Icon, Input, Modal, Select, Spinner } from "@expense/ui";
import { api, download } from "../lib/api";
import { notifyDataChanged, useDebounced, useFetch } from "../lib/hooks";
import { useAuth } from "../lib/auth";
import { useRefData } from "../lib/refdata";
import { useToast } from "../lib/toast";
import { money } from "../lib/format";
import TransactionForm from "../components/TransactionForm";
import TransactionList from "../components/TransactionList";

export default function Transactions() {
  const { user } = useAuth();
  const { categories, accounts } = useRefData();
  const toast = useToast();
  const [f, setF] = useState({ q: "", categoryId: "", accountId: "", type: "", from: "", to: "", sort: "date", order: "desc" });
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null);
  const q = useDebounced(f.q, 300);
  const query = { page, size: 20, ...f, q };
  const { data, loading } = useFetch("/transactions", query);
  const set = (k) => (e) => { setF((x) => ({ ...x, [k]: e.target.value })); setPage(1); };

  async function remove(t) {
    if (!window.confirm(`Delete "${t.description || "this transaction"}"?`)) return;
    try { await api(`/transactions/${t.id}`, { method: "DELETE" }); toast("Deleted", "info"); notifyDataChanged(); } catch (e) { toast(e.message, "bad"); }
  }
  const exportCsv = () => download("/transactions/export", "transactions.csv", { ...f, q }).catch((e) => toast(e.message, "bad"));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="font-display text-2xl font-bold">Transactions</h1><p className="text-sm text-ink-500">{data ? `${data.total} result${data.total === 1 ? "" : "s"}` : "Loading…"}</p></div>
        <Button variant="soft" onClick={exportCsv}><Icon name="download" size={16} /> Export CSV</Button>
      </div>

      <Card>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Input placeholder="Search description…" aria-label="Search" value={f.q} onChange={set("q")} />
          <Select aria-label="Category" value={f.categoryId} onChange={set("categoryId")}>
            <option value="">All categories</option><option value="none">Uncategorised</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
          </Select>
          <Select aria-label="Account" value={f.accountId} onChange={set("accountId")}>
            <option value="">All accounts</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
          <Select aria-label="Type" value={f.type} onChange={set("type")}>
            <option value="">Income & expenses</option><option value="EXPENSE">Expenses only</option><option value="INCOME">Income only</option>
          </Select>
          <Input type="date" aria-label="From date" value={f.from} onChange={set("from")} />
          <Input type="date" aria-label="To date" value={f.to} onChange={set("to")} />
          <Select aria-label="Sort by" value={f.sort} onChange={set("sort")}><option value="date">Sort by date</option><option value="amount">Sort by amount</option></Select>
          <Select aria-label="Order" value={f.order} onChange={set("order")}><option value="desc">Newest / largest first</option><option value="asc">Oldest / smallest first</option></Select>
        </div>
        {data && (
          <p className="mt-4 flex flex-wrap gap-x-6 text-sm text-ink-500">
            <span>Income <strong className="num text-pine">{money(data.totals.income, user.currency)}</strong></span>
            <span>Spent <strong className="num text-ink-900">{money(data.totals.expense, user.currency)}</strong></span>
            <span className="text-xs">for the current filters</span>
          </p>
        )}
      </Card>

      <Card>
        {loading && !data ? <Spinner /> : data?.items.length ? (
          <TransactionList items={data.items} base={user.currency} onEdit={setEditing} onDelete={remove} />
        ) : <Empty icon="list" title="No matching transactions" hint="Try clearing filters, or add a transaction with the + button." />}
        {data && data.pages > 1 && (
          <div className="mt-4 flex items-center justify-between border-t border-ink-900/10 pt-4 text-sm">
            <Button size="sm" variant="soft" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
            <span className="text-ink-500">Page {data.page} of {data.pages}</span>
            <Button size="sm" variant="soft" disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)}>Next</Button>
          </div>
        )}
      </Card>

      <Modal open={!!editing} onClose={() => setEditing(null)} title="Edit transaction">
        {editing && <TransactionForm initial={editing} onSaved={() => setEditing(null)} />}
      </Modal>
    </div>
  );
}
