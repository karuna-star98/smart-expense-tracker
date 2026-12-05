import React from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { dayLabel, money, monthLabel } from "../lib/format";

const INCOME = "#0E7C66";
const EXPENSE = "#D9482A";
const axis = { fontSize: 11, fill: "#5E7A7E" };

export function CashflowChart({ series, interval = "day", currency, height = 240 }) {
  const label = (b) => (interval === "month" ? monthLabel(b) : dayLabel(b));
  return (
    <div style={{ height }} role="img" aria-label="Income and expenses over time">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="gi" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={INCOME} stopOpacity={0.35} /><stop offset="100%" stopColor={INCOME} stopOpacity={0} /></linearGradient>
            <linearGradient id="ge" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={EXPENSE} stopOpacity={0.35} /><stop offset="100%" stopColor={EXPENSE} stopOpacity={0} /></linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="rgba(15,42,46,0.08)" />
          <XAxis dataKey="bucket" tickFormatter={label} tick={axis} tickLine={false} axisLine={false} minTickGap={24} />
          <YAxis tickFormatter={(v) => money(v, currency, { compact: true })} tick={axis} tickLine={false} axisLine={false} width={56} />
          <Tooltip formatter={(v, n) => [money(v, currency), n === "income" ? "Income" : "Spent"]} labelFormatter={label} />
          <Area type="monotone" dataKey="income" stroke={INCOME} strokeWidth={2} fill="url(#gi)" />
          <Area type="monotone" dataKey="expense" stroke={EXPENSE} strokeWidth={2} fill="url(#ge)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function MonthlyBars({ series, currency, height = 240 }) {
  return (
    <div style={{ height }} role="img" aria-label="Monthly income versus spending">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={2}>
          <CartesianGrid vertical={false} stroke="rgba(15,42,46,0.08)" />
          <XAxis dataKey="bucket" tickFormatter={monthLabel} tick={axis} tickLine={false} axisLine={false} />
          <YAxis tickFormatter={(v) => money(v, currency, { compact: true })} tick={axis} tickLine={false} axisLine={false} width={56} />
          <Tooltip formatter={(v, n) => [money(v, currency), n === "income" ? "Income" : "Spent"]} labelFormatter={monthLabel} />
          <Bar dataKey="income" fill={INCOME} radius={[4, 4, 0, 0]} />
          <Bar dataKey="expense" fill={EXPENSE} radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CategoryDonut({ items, total, currency, height = 200 }) {
  return (
    <div>
      <div className="relative" style={{ height }} role="img" aria-label="Spending by category">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={items} dataKey="total" nameKey="name" innerRadius="62%" outerRadius="92%" paddingAngle={2} stroke="none">
              {items.map((c, i) => <Cell key={c.categoryId || i} fill={c.color} />)}
            </Pie>
            <Tooltip formatter={(v, n) => [money(v, currency), n]} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xs text-ink-500">Total</span>
          <span className="num text-lg font-semibold">{money(total, currency, { compact: true })}</span>
        </div>
      </div>
      <ul className="mt-3 space-y-1.5">
        {items.slice(0, 6).map((c, i) => (
          <li key={c.categoryId || i} className="flex items-center gap-2 text-sm">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: c.color }} />
            <span className="flex-1 truncate">{c.icon} {c.name}</span>
            <span className="num text-ink-500">{c.percent}%</span>
            <span className="num w-20 text-right font-medium">{money(c.total, currency)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
