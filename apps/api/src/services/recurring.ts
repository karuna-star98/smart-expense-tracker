import { prisma } from "../prisma";
import { num } from "../utils";
import { getRates } from "../lib/currency";
import { nextRun } from "../lib/recurrence";
import { fingerprint, signed, toBase } from "./transactions";
import { evaluateBudgetsForUser } from "./alerts";

const MAX_CATCHUP = 400;

/**
 * Posts every due recurring rule (including missed occurrences while the worker was down).
 * Idempotent through Transaction.fingerprint = hash(ruleId, occurrence).
 */
export async function runDueRecurring(now = new Date()): Promise<{ rules: number; posted: number }> {
  const due = await prisma.recurringRule.findMany({
    where: { active: true, nextRun: { lte: now } },
    include: { user: { select: { id: true, currency: true } } },
  });
  const rates = await getRates();
  let posted = 0;
  const touchedUsers = new Set<string>();

  for (const rule of due) {
    let cursor = rule.nextRun;
    let count = 0;
    const rows = [];
    while (cursor.getTime() <= now.getTime() && count < MAX_CATCHUP) {
      const amount = signed(num(rule.amount), rule.type);
      const { amountBase, fxRate } = toBase(amount, rule.currency, rule.user.currency, rates);
      rows.push({
        userId: rule.userId,
        amount,
        currency: rule.currency,
        amountBase,
        fxRate,
        description: rule.description,
        categoryId: rule.categoryId,
        accountId: rule.accountId,
        date: cursor,
        source: "manual",
        recurringId: rule.id,
        fingerprint: fingerprint(["rec", rule.id, cursor.toISOString()]),
      });
      cursor = nextRun(rule.pattern, cursor);
      count++;
    }
    const lastRun = rows.length ? (rows[rows.length - 1].date as Date) : rule.lastRun;
    await prisma.$transaction([
      prisma.transaction.createMany({ data: rows, skipDuplicates: true }),
      prisma.recurringRule.update({ where: { id: rule.id }, data: { nextRun: cursor, lastRun } }),
      prisma.notification.createMany({
        data: rows.slice(-1).map((r) => ({
          userId: rule.userId,
          type: "RECURRING_POSTED",
          title: "Recurring transaction posted",
          message: `${rule.description || "Recurring"} (${rule.currency} ${num(rule.amount).toFixed(2)}) was added automatically.`,
          dedupeKey: `rec:${rule.id}:${(r.date as Date).toISOString()}`,
        })),
        skipDuplicates: true,
      }),
    ]);
    posted += rows.length;
    if (rows.length) touchedUsers.add(rule.userId);
  }
  for (const uid of touchedUsers) await evaluateBudgetsForUser(uid, now).catch((e) => console.error("[alerts]", e));
  return { rules: due.length, posted };
}

export async function evaluateAllBudgets(now = new Date()): Promise<number> {
  const users = await prisma.budget.findMany({ distinct: ["userId"], select: { userId: true } });
  let created = 0;
  for (const u of users) created += await evaluateBudgetsForUser(u.userId, now).catch(() => 0);
  return created;
}
