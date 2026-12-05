import { prisma } from "../prisma";
import { num, round2 } from "../utils";
import { daysInUTCMonth, monthStart, addMonths } from "../lib/period";
import type { BudgetStatus } from "./budgets";

export interface Insight { id: string; severity: "info" | "warn" | "good"; title: string; message: string }
export interface Subscription { name: string; every: "weekly" | "monthly"; amount: number; monthlyCost: number; lastDate: string; occurrences: number }

const money = (n: number, cur: string) => `${cur} ${Math.round(n).toLocaleString("en-US")}`;
const normalize = (d: string) => d.toLowerCase().replace(/[0-9#*]+/g, " ").replace(/\s+/g, " ").trim();

export function detectSubscriptions(rows: Array<{ date: Date; amountBase: number; description: string | null }>): Subscription[] {
  const groups = new Map<string, typeof rows>();
  for (const r of rows) {
    if (!r.description || r.amountBase >= 0) continue;
    const key = normalize(r.description);
    if (key.length < 3) continue;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const out: Subscription[] = [];
  for (const [name, list] of groups) {
    if (list.length < 3) continue;
    list.sort((a, b) => a.date.getTime() - b.date.getTime());
    const amounts = list.map((l) => Math.abs(l.amountBase));
    const avg = amounts.reduce((a, b) => a + b, 0) / amounts.length;
    if (amounts.some((a) => Math.abs(a - avg) / avg > 0.1)) continue;
    const gaps = list.slice(1).map((l, i) => (l.date.getTime() - list[i].date.getTime()) / 86400000);
    const meanGap = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    const steady = gaps.every((g) => Math.abs(g - meanGap) <= Math.max(3, meanGap * 0.2));
    if (!steady) continue;
    const every = meanGap >= 25 && meanGap <= 35 ? "monthly" : meanGap >= 6 && meanGap <= 8 ? "weekly" : null;
    if (!every) continue;
    out.push({
      name: name.replace(/\b\w/g, (c) => c.toUpperCase()),
      every,
      amount: round2(avg),
      monthlyCost: round2(every === "monthly" ? avg : avg * 4.33),
      lastDate: list[list.length - 1].date.toISOString(),
      occurrences: list.length,
    });
  }
  return out.sort((a, b) => b.monthlyCost - a.monthlyCost);
}

export async function buildInsights(userId: string, base: string, budgets: BudgetStatus[], now = new Date()) {
  const insights: Insight[] = [];
  const mStart = monthStart(now);
  const prevStart = addMonths(mStart, -1);
  const dayOfMonth = now.getUTCDate();
  const dim = daysInUTCMonth(now);

  const rows = await prisma.transaction.findMany({
    where: { userId, date: { gte: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 4, 1)), lte: now } },
    select: { date: true, amountBase: true, description: true, categoryId: true, category: { select: { name: true } } },
  });
  const tx = rows.map((r) => ({ date: r.date, amountBase: num(r.amountBase), description: r.description, cat: r.category?.name ?? "Uncategorised" }));

  const cur = tx.filter((t) => t.date >= mStart);
  const spent = -cur.filter((t) => t.amountBase < 0).reduce((a, t) => a + t.amountBase, 0);
  const income = cur.filter((t) => t.amountBase > 0).reduce((a, t) => a + t.amountBase, 0);

  // 1. Forecast
  if (spent > 0 && dayOfMonth >= 3) {
    const projected = (spent / dayOfMonth) * dim;
    const overall = budgets.find((b) => b.categoryId === null && b.period === "monthly" && b.state !== "upcoming");
    if (overall && projected > overall.limit) {
      insights.push({ id: "forecast-over", severity: "warn", title: "On pace to overshoot", message: `At this pace you'll spend about ${money(projected, base)} this month, ${money(projected - overall.limit, base)} over your ${money(overall.limit, base)} budget.` });
    } else {
      insights.push({ id: "forecast", severity: "info", title: "Month-end forecast", message: `Projected spend this month: about ${money(projected, base)}${overall ? ` of your ${money(overall.limit, base)} budget` : ""}.` });
    }
  }

  // 2. Category movers vs same point last month
  const byCat = (list: typeof tx) => {
    const m = new Map<string, number>();
    for (const t of list) if (t.amountBase < 0) m.set(t.cat, (m.get(t.cat) ?? 0) - t.amountBase);
    return m;
  };
  const prevSame = tx.filter((t) => t.date >= prevStart && t.date < mStart && t.date.getUTCDate() <= dayOfMonth);
  const curMap = byCat(cur);
  const prevMap = byCat(prevSame);
  const movers = [...curMap.entries()]
    .map(([cat, v]) => ({ cat, v, p: prevMap.get(cat) ?? 0 }))
    .filter((m) => m.p > 0 && m.v > m.p * 1.3 && m.v - m.p > 0.03 * Math.max(spent, 1))
    .sort((a, b) => b.v - b.p - (a.v - a.p))
    .slice(0, 2);
  for (const m of movers) {
    insights.push({ id: `mover-${m.cat}`, severity: "warn", title: `${m.cat} is trending up`, message: `${m.cat} spending is ${Math.round((m.v / m.p - 1) * 100)}% higher than at this point last month (${money(m.v, base)} vs ${money(m.p, base)}).` });
  }
  const drops = [...prevMap.entries()]
    .map(([cat, p]) => ({ cat, p, v: curMap.get(cat) ?? 0 }))
    .filter((m) => m.p > 0.05 * Math.max(spent, 1) && m.v < m.p * 0.7)
    .slice(0, 1);
  for (const m of drops) insights.push({ id: `drop-${m.cat}`, severity: "good", title: `Nice, ${m.cat} is down`, message: `You've spent ${money(m.p - m.v, base)} less on ${m.cat} than at this point last month.` });

  // 3. Savings rate
  if (income > 0) {
    const rate = Math.round(((income - spent) / income) * 100);
    insights.push({ id: "savings", severity: rate >= 20 ? "good" : rate < 0 ? "warn" : "info", title: `Savings rate ${rate}%`, message: rate < 0 ? "You're spending more than you earn this month." : `You've kept ${rate}% of this month's income so far.` });
  }

  // 4. Budget risk
  for (const b of budgets.filter((x) => x.state === "warning" || x.state === "exceeded").slice(0, 2)) {
    insights.push({ id: `budget-${b.id}`, severity: "warn", title: `${b.categoryName} budget ${b.state === "exceeded" ? "exceeded" : "nearly used"}`, message: `${Math.round(b.percent)}% used (${money(b.spent, base)} of ${money(b.limit, base)}).` });
  }

  const subscriptions = detectSubscriptions(tx);
  if (subscriptions.length) {
    const total = subscriptions.reduce((a, s) => a + s.monthlyCost, 0);
    insights.push({ id: "subs", severity: "info", title: `${subscriptions.length} recurring payment${subscriptions.length > 1 ? "s" : ""} detected`, message: `About ${money(total, base)} a month goes to repeating charges like ${subscriptions[0].name}.` });
  }
  return { insights, subscriptions };
}
