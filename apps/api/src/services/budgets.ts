import { prisma } from "../prisma";
import { num, round2 } from "../utils";
import { convert, type RateTable } from "../lib/currency";
import { budgetWindow, type BudgetPeriod } from "../lib/period";

export type BudgetState = "upcoming" | "ok" | "warning" | "exceeded";

export interface BudgetStatus {
  id: string;
  categoryId: string | null;
  categoryName: string;
  icon: string | null;
  color: string | null;
  period: BudgetPeriod;
  amount: number;
  currency: string;
  limit: number; // in the user's base currency
  spent: number; // base currency
  remaining: number;
  percent: number;
  alertAt: number;
  state: BudgetState;
  startOn: string;
  windowStart: string;
  windowEnd: string;
}

export async function budgetStatuses(userId: string, base: string, rates: RateTable, now = new Date()): Promise<BudgetStatus[]> {
  const budgets = await prisma.budget.findMany({
    where: { userId },
    include: { category: { select: { name: true, icon: true, color: true } } },
    orderBy: { createdAt: "asc" },
  });
  return Promise.all(
    budgets.map(async (b) => {
      const period = b.period as BudgetPeriod;
      const win = budgetWindow(period, b.startOn, now);
      const agg = await prisma.transaction.aggregate({
        _sum: { amountBase: true },
        where: {
          userId,
          amountBase: { lt: 0 },
          date: { gte: win.start, lt: win.end },
          ...(b.categoryId ? { categoryId: b.categoryId } : {}),
        },
      });
      const spent = round2(-num(agg._sum.amountBase));
      const limit = round2(convert(num(b.amount), b.currency, base, rates));
      const percent = limit > 0 ? Math.round((spent / limit) * 1000) / 10 : 0;
      const state: BudgetState = win.upcoming ? "upcoming" : percent >= 100 ? "exceeded" : percent >= b.alertAt ? "warning" : "ok";
      return {
        id: b.id,
        categoryId: b.categoryId,
        categoryName: b.category?.name ?? "All spending",
        icon: b.category?.icon ?? "🎯",
        color: b.category?.color ?? null,
        period,
        amount: num(b.amount),
        currency: b.currency,
        limit,
        spent,
        remaining: round2(limit - spent),
        percent,
        alertAt: b.alertAt,
        state,
        startOn: b.startOn.toISOString(),
        windowStart: win.start.toISOString(),
        windowEnd: win.end.toISOString(),
      };
    }),
  );
}
