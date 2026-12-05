import React, { useState } from "react";
import { Card, Empty, Spinner } from "@expense/ui";
import { useFetch } from "../lib/hooks";
import { useAuth } from "../lib/auth";
import { money } from "../lib/format";
import { CashflowChart, CategoryDonut, MonthlyBars } from "../components/Charts";
import BudgetRow from "../components/BudgetRow";

function Kpi({ label, value, sub, tone }) {
  return (
    <div className="rounded-2xl border border-ink-900/10 bg-white p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-500">{label}</p>
      <p className={`num mt-1 text-2xl font-bold ${tone || ""}`}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-ink-500">{sub}</p>}
    </div>
  );
}

export default function Reports() {
  const { user } = useAuth();
  const [period, setPeriod] = useState("month");
  const base = user.currency;
  const sum = useFetch("/reports/summary", { period });
  const flow = useFetch("/reports/cashflow", period === "year" ? { interval: "month" } : { interval: "day", ...rangeFor(period) });
  const trend = useFetch("/reports/cashflow", { interval: "month" });
  const cats = useFetch("/reports/categories", { period, type: "EXPENSE" });
  const merchants = useFetch("/reports/top-merchants", { period, limit: 6 });
  const burn = useFetch("/reports/budget-burn");
  const s = sum.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="font-display text-2xl font-bold">Reports</h1><p className="text-sm text-ink-500">All figures in {base}</p></div>
        <div role="tablist" aria-label="Period" className="inline-flex rounded-lg bg-ink-900/5 p-1">
          {["week", "month", "year"].map((p) => (
            <button key={p} role="tab" aria-selected={period === p} onClick={() => setPeriod(p)} className={`rounded-md px-4 py-1.5 text-sm font-medium capitalize ${period === p ? "bg-white shadow-sm" : "text-ink-500"}`}>{p}</button>
          ))}
        </div>
      </div>

      {s ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi label="Income" value={money(s.income, base)} tone="text-pine" sub={`prev ${money(s.previous.income, base)}`} />
          <Kpi label="Spent" value={money(s.spend, base)} sub={s.spendChangePct === null ? "no previous data" : `${s.spendChangePct > 0 ? "▲" : "▼"} ${Math.abs(s.spendChangePct)}% vs previous`} />
          <Kpi label="Net" value={money(s.net, base, { sign: true })} tone={s.net < 0 ? "text-coral" : "text-pine"} sub={`${s.txnCount} transactions`} />
          <Kpi label="Savings rate" value={s.savingsRate === null ? "—" : `${s.savingsRate}%`} sub={s.projectedSpend ? `projected spend ${money(s.projectedSpend, base)}` : undefined} />
        </div>
      ) : <Spinner />}

      <div className="grid gap-6 lg:grid-cols-[1.7fr_1fr]">
        <Card title={period === "year" ? "Cash flow by month" : "Cash flow by day"}>{flow.data ? <CashflowChart series={flow.data.series} interval={flow.data.interval} currency={base} /> : <Spinner />}</Card>
        <Card title="Where it went">{cats.data?.items.length ? <CategoryDonut items={cats.data.items} total={cats.data.total} currency={base} /> : <Empty icon="chart" title="No spending in this period" />}</Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Last 12 months">{trend.data ? <MonthlyBars series={trend.data.series} currency={base} /> : <Spinner />}</Card>
        <Card title="Top merchants">
          {merchants.data?.items.length ? (
            <ol className="space-y-3">
              {merchants.data.items.map((m, i) => (
                <li key={m.name} className="flex items-center gap-3 text-sm"><span className="num w-5 text-ink-400">{i + 1}</span><span className="flex-1 truncate">{m.name}</span><span className="text-xs text-ink-500">{m.count}×</span><span className="num w-24 text-right font-medium">{money(m.total, base)}</span></li>
              ))}
            </ol>
          ) : <Empty icon="receipt" title="No data yet" />}
        </Card>
      </div>

      <Card title="Budget burn">
        {burn.data?.items.length ? <div className="grid gap-6 md:grid-cols-2">{burn.data.items.map((b) => <BudgetRow key={b.id} b={b} base={base} />)}</div> : <Empty icon="target" title="No budgets configured" />}
      </Card>
    </div>
  );
}

function rangeFor(period) {
  const now = new Date();
  if (period === "week") {
    const day = (now.getUTCDay() + 6) % 7;
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - day));
    const end = new Date(start.getTime() + 6 * 86400000);
    return { from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10) };
  }
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0));
  return { from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10) };
}
