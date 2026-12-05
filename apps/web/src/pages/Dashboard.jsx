import React from "react";
import { Link } from "react-router-dom";
import { Badge, Card, Empty, Icon, Spinner } from "@expense/ui";
import { useFetch } from "../lib/hooks";
import { useAuth } from "../lib/auth";
import { money } from "../lib/format";
import TransactionForm from "../components/TransactionForm";
import TransactionList from "../components/TransactionList";
import BudgetRow from "../components/BudgetRow";
import { CashflowChart, CategoryDonut } from "../components/Charts";

function Hero({ s }) {
  const cur = s.currency;
  const b = s.budget;
  const monthPct = Math.round((s.dayIndex / s.totalDays) * 100);
  const pace = b ? b.percent - monthPct : 0;
  return (
    <section className="overflow-hidden rounded-3xl bg-ink-900 p-6 text-chalk md:p-8">
      <div className="grid gap-6 md:grid-cols-[1.4fr_1fr]">
        <div>
          <p className="text-sm text-chalk/60">{b ? (b.left >= 0 ? "Left to spend this month" : "Over budget this month by") : "Net this month"}</p>
          <p className="num mt-1 text-5xl font-bold md:text-6xl" data-testid="hero-amount">{money(b ? Math.abs(b.left) : s.net, cur)}</p>
          {b ? (
            <div className="mt-5">
              <div className="relative h-3 overflow-hidden rounded-full bg-white/15" aria-hidden="true">
                <div className={`h-full rounded-full ${b.percent >= 100 ? "bg-coral" : pace > 10 ? "bg-marigold" : "bg-[#5fd3b3]"}`} style={{ width: `${Math.min(100, b.percent)}%` }} />
                <div className="absolute inset-y-0 w-0.5 bg-white" style={{ left: `${monthPct}%` }} />
              </div>
              <p className="mt-2 text-sm text-chalk/70">
                {b.percent}% of {money(b.limit, cur)} used · day {s.dayIndex} of {s.totalDays} ({monthPct}% of month){" "}
                <span className={pace > 10 ? "text-marigold" : "text-[#5fd3b3]"}>{pace > 10 ? "· ahead of pace" : pace < -10 ? "· well under pace" : "· on pace"}</span>
              </p>
            </div>
          ) : (
            <p className="mt-3 max-w-sm text-sm text-chalk/70">Set a monthly <Link to="/budgets" className="underline">budget</Link> to see how much you have left and whether you're on pace.</p>
          )}
        </div>
        <dl className="grid grid-cols-2 gap-4 self-end text-sm">
          <div><dt className="text-chalk/60">Income</dt><dd className="num text-xl font-semibold">{money(s.monthIncome, cur)}</dd></div>
          <div><dt className="text-chalk/60">Spent</dt><dd className="num text-xl font-semibold">{money(s.monthSpend, cur)}</dd></div>
          <div><dt className="text-chalk/60">Savings rate</dt><dd className="num text-xl font-semibold">{s.savingsRate === null ? "—" : `${s.savingsRate}%`}</dd></div>
          <div><dt className="text-chalk/60">Projected spend</dt><dd className="num text-xl font-semibold">{s.projectedSpend === null ? "—" : money(s.projectedSpend, cur)}</dd></div>
        </dl>
      </div>
    </section>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const summary = useFetch("/reports/summary", { period: "month" });
  const recent = useFetch("/transactions", { page: 1, size: 6 });
  const cash = useFetch("/reports/cashflow", { interval: "day" });
  const cats = useFetch("/reports/categories", { period: "month", type: "EXPENSE" });
  const burn = useFetch("/reports/budget-burn");
  const insights = useFetch("/reports/insights");
  const base = user.currency;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold md:text-3xl">Hi {user.name?.split(" ")[0] || "there"} 👋</h1>
        <p className="text-sm text-ink-500">{new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}</p>
      </div>

      {summary.data ? <Hero s={summary.data} /> : <div className="grid h-48 place-items-center rounded-3xl bg-ink-900/5"><Spinner /></div>}

      <div className="grid gap-6 lg:grid-cols-[1fr_1.7fr]">
        <Card title="Quick add"><TransactionForm compact /></Card>
        <Card title="Recent transactions" action={<Link to="/transactions" className="text-sm font-medium text-pine hover:underline">View all</Link>}>
          {recent.loading && !recent.data ? <Spinner /> : recent.data?.items.length ? <TransactionList items={recent.data.items} base={base} /> : (
            <Empty icon="receipt" title="No transactions yet" hint="Add your first expense, or import a bank CSV." action={<Link to="/import" className="text-sm font-medium text-pine hover:underline">Import a CSV</Link>} />
          )}
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.7fr_1fr]">
        <Card title="Cash flow, last 30 days">{cash.data ? <CashflowChart series={cash.data.series} currency={base} /> : <Spinner />}</Card>
        <Card title="Spending by category">
          {cats.data?.items.length ? <CategoryDonut items={cats.data.items} total={cats.data.total} currency={base} /> : <Empty icon="chart" title="Nothing spent yet this month" />}
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Budgets" action={<Link to="/budgets" className="text-sm font-medium text-pine hover:underline">Manage</Link>}>
          {burn.data?.items.length ? <div className="space-y-5">{burn.data.items.slice(0, 4).map((b) => <BudgetRow key={b.id} b={b} base={base} />)}</div> : <Empty icon="target" title="No budgets yet" hint="Budgets warn you at 80% so you can adjust before it's too late." action={<Link to="/budgets" className="text-sm font-medium text-pine hover:underline">Create a budget</Link>} />}
        </Card>
        <Card title="Smart insights" action={<Badge tone="good"><Icon name="sparkle" size={12} /> auto</Badge>}>
          {insights.data?.insights.length ? (
            <ul className="space-y-3">
              {insights.data.insights.map((i) => (
                <li key={i.id} className="flex gap-3">
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${i.severity === "warn" ? "bg-marigold" : i.severity === "good" ? "bg-pine" : "bg-ink-400"}`} />
                  <div><p className="text-sm font-medium">{i.title}</p><p className="text-sm text-ink-500">{i.message}</p></div>
                </li>
              ))}
            </ul>
          ) : <Empty icon="sparkle" title="Insights appear as you add data" hint="Forecasts, category trends and subscription detection." />}
        </Card>
      </div>
    </div>
  );
}
