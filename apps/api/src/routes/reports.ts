import { Router } from "express";
import { z } from "zod";
import { prisma } from "../prisma";
import { asyncHandler, num, round2, addDaysUTC, startOfUTCDay } from "../utils";
import { getRates } from "../lib/currency";
import { addMonths, daysInUTCMonth, monthStart, reportRange } from "../lib/period";
import { parseApiDate } from "../lib/dates";
import { budgetStatuses } from "../services/budgets";
import { buildInsights } from "../services/insights";
import { getUserBase } from "../services/transactions";

const r = Router();

const periodQ = z.enum(["week", "month", "year"]).default("month");

async function totals(userId: string, start: Date, end: Date) {
  const where = { userId, date: { gte: start, lt: end } };
  const [inc, exp, count] = await Promise.all([
    prisma.transaction.aggregate({ where: { ...where, amountBase: { gt: 0 } }, _sum: { amountBase: true } }),
    prisma.transaction.aggregate({ where: { ...where, amountBase: { lt: 0 } }, _sum: { amountBase: true } }),
    prisma.transaction.count({ where }),
  ]);
  return { income: round2(num(inc._sum.amountBase)), spend: round2(-num(exp._sum.amountBase)), count };
}

/** Headline KPIs: income, spend, net, savings rate, previous-period comparison, forecast and budget pace. */
r.get("/summary", asyncHandler(async (req, res) => {
  const userId = req.user!.id;
  const period = periodQ.parse(req.query.period);
  const now = new Date();
  const { current, previous } = reportRange(period, now);
  const [base, rates, cur, prev] = await Promise.all([getUserBase(userId), getRates(), totals(userId, current.start, current.end), totals(userId, previous.start, previous.end)]);

  const totalDays = Math.round((current.end.getTime() - current.start.getTime()) / 86400000);
  const dayIndex = Math.min(totalDays, Math.max(1, Math.ceil((now.getTime() - current.start.getTime()) / 86400000)));
  const projectedSpend = period === "month" && dayIndex >= 1 ? round2((cur.spend / dayIndex) * daysInUTCMonth(now)) : null;

  // Budget pace (monthly budgets only): overall budget if present, else sum of category budgets.
  let budget: { limit: number; spent: number; percent: number; left: number } | null = null;
  const statuses = (await budgetStatuses(userId, base, rates, now)).filter((b) => b.period === "monthly" && b.state !== "upcoming");
  if (statuses.length) {
    const overall = statuses.find((b) => b.categoryId === null);
    const limit = overall ? overall.limit : statuses.reduce((a, b) => a + b.limit, 0);
    const spent = overall ? overall.spent : statuses.reduce((a, b) => a + b.spent, 0);
    budget = { limit: round2(limit), spent: round2(spent), percent: limit ? Math.round((spent / limit) * 1000) / 10 : 0, left: round2(limit - spent) };
  }

  res.json({
    period,
    start: current.start.toISOString(),
    end: current.end.toISOString(),
    currency: base,
    // spec-compatible keys
    monthIncome: cur.income,
    monthSpend: cur.spend,
    net: round2(cur.income - cur.spend),
    // richer fields
    income: cur.income,
    spend: cur.spend,
    txnCount: cur.count,
    savingsRate: cur.income > 0 ? Math.round(((cur.income - cur.spend) / cur.income) * 100) : null,
    previous: { income: prev.income, spend: prev.spend },
    spendChangePct: prev.spend > 0 ? Math.round(((cur.spend - prev.spend) / prev.spend) * 100) : null,
    projectedSpend,
    dayIndex,
    totalDays,
    budget,
  });
}));

const cashflowQ = z.object({
  from: z.string().refine((s) => parseApiDate(s) !== null).optional(),
  to: z.string().refine((s) => parseApiDate(s) !== null).optional(),
  interval: z.enum(["day", "month"]).default("day"),
});

/** Time series of income/expense/net for charts (zero-filled). */
r.get("/cashflow", asyncHandler(async (req, res) => {
  const userId = req.user!.id;
  const q = cashflowQ.parse(req.query);
  const now = new Date();
  let start: Date, end: Date;
  if (q.interval === "month") {
    end = q.to ? addMonths(monthStart(parseApiDate(q.to)!), 1) : addMonths(monthStart(now), 1);
    start = q.from ? monthStart(parseApiDate(q.from)!) : addMonths(end, -12);
  } else {
    end = q.to ? addDaysUTC(startOfUTCDay(parseApiDate(q.to)!), 1) : addDaysUTC(startOfUTCDay(now), 1);
    start = q.from ? startOfUTCDay(parseApiDate(q.from)!) : addDaysUTC(end, -30);
  }
  if ((end.getTime() - start.getTime()) / 86400000 > 800) return res.status(400).json({ error: "Range too large (max ~2 years)", code: "range_too_large" });

  const rows = await prisma.transaction.findMany({ where: { userId, date: { gte: start, lt: end } }, select: { date: true, amountBase: true } });
  const keyOf = (d: Date) => (q.interval === "month" ? d.toISOString().slice(0, 7) : d.toISOString().slice(0, 10));
  const buckets = new Map<string, { bucket: string; income: number; expense: number; net: number }>();
  if (q.interval === "month") {
    for (let d = start; d < end; d = addMonths(d, 1)) buckets.set(keyOf(d), { bucket: keyOf(d), income: 0, expense: 0, net: 0 });
  } else {
    for (let d = start; d < end; d = addDaysUTC(d, 1)) buckets.set(keyOf(d), { bucket: keyOf(d), income: 0, expense: 0, net: 0 });
  }
  for (const t of rows) {
    const b = buckets.get(keyOf(t.date));
    if (!b) continue;
    const v = num(t.amountBase);
    if (v > 0) b.income += v; else b.expense += -v;
  }
  const series = [...buckets.values()].map((b) => ({ bucket: b.bucket, income: round2(b.income), expense: round2(b.expense), net: round2(b.income - b.expense) }));
  res.json({ interval: q.interval, currency: await getUserBase(userId), series });
}));

/** Category breakdown for pie / ranked bars. */
r.get("/categories", asyncHandler(async (req, res) => {
  const userId = req.user!.id;
  const q = z.object({ period: periodQ, type: z.enum(["EXPENSE", "INCOME"]).default("EXPENSE") }).parse(req.query);
  const { current } = reportRange(q.period, new Date());
  const groups = await prisma.transaction.groupBy({
    by: ["categoryId"],
    where: { userId, date: { gte: current.start, lt: current.end }, amountBase: q.type === "EXPENSE" ? { lt: 0 } : { gt: 0 } },
    _sum: { amountBase: true },
    _count: { _all: true },
  });
  const cats = await prisma.category.findMany({ where: { userId }, select: { id: true, name: true, icon: true, color: true } });
  const byId = new Map(cats.map((c) => [c.id, c]));
  const rows = groups.map((g) => {
    const c = g.categoryId ? byId.get(g.categoryId) : undefined;
    return { categoryId: g.categoryId, name: c?.name ?? "Uncategorised", icon: c?.icon ?? "❔", color: c?.color ?? "#8D99AE", total: round2(Math.abs(num(g._sum.amountBase))), count: g._count._all };
  }).sort((a, b) => b.total - a.total);
  const sum = rows.reduce((a, x) => a + x.total, 0);
  res.json({ period: q.period, type: q.type, currency: await getUserBase(userId), total: round2(sum), items: rows.map((x) => ({ ...x, percent: sum ? Math.round((x.total / sum) * 1000) / 10 : 0 })) });
}));

/** Budget burn gauges (spec: /reports/budget-burn). */
r.get("/budget-burn", asyncHandler(async (req, res) => {
  const userId = req.user!.id;
  const [base, rates] = await Promise.all([getUserBase(userId), getRates()]);
  res.json({ currency: base, items: await budgetStatuses(userId, base, rates) });
}));

/** Smart nudges: forecast, category movers, savings rate, subscriptions. */
r.get("/insights", asyncHandler(async (req, res) => {
  const userId = req.user!.id;
  const [base, rates] = await Promise.all([getUserBase(userId), getRates()]);
  const budgets = await budgetStatuses(userId, base, rates);
  res.json({ currency: base, ...(await buildInsights(userId, base, budgets)) });
}));

/** Top merchants / descriptions by spend. */
r.get("/top-merchants", asyncHandler(async (req, res) => {
  const userId = req.user!.id;
  const q = z.object({ period: periodQ, limit: z.coerce.number().int().min(1).max(20).default(5) }).parse(req.query);
  const { current } = reportRange(q.period, new Date());
  const rows = await prisma.transaction.findMany({ where: { userId, amountBase: { lt: 0 }, date: { gte: current.start, lt: current.end }, description: { not: null } }, select: { description: true, amountBase: true } });
  const m = new Map<string, { name: string; total: number; count: number }>();
  for (const t of rows) {
    const key = (t.description || "").trim().toLowerCase();
    if (!key) continue;
    const e = m.get(key) ?? { name: t.description!.trim(), total: 0, count: 0 };
    e.total += -num(t.amountBase); e.count++;
    m.set(key, e);
  }
  res.json({ currency: await getUserBase(userId), items: [...m.values()].map((x) => ({ ...x, total: round2(x.total) })).sort((a, b) => b.total - a.total).slice(0, q.limit) });
}));

export default r;
