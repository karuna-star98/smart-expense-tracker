import { prisma } from "../prisma";
import { getRates } from "../lib/currency";
import { budgetStatuses } from "./budgets";
import { getUserBase } from "./transactions";

/** Log-only email stub: plug in SES / SendGrid / Resend here. */
export async function sendEmailStub(to: string, subject: string, body: string) {
  if (process.env.NODE_ENV !== "test") console.log(`[email-stub] to=${to} subject="${subject}" body="${body}"`);
}

const money = (n: number, cur: string) => `${cur} ${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

/**
 * Creates (deduplicated) notifications when a budget crosses its alert threshold (default 80%) or 100%.
 * Idempotent: one notification per budget / window / level.
 */
export async function evaluateBudgetsForUser(userId: string, now = new Date()): Promise<number> {
  const [base, rates] = await Promise.all([getUserBase(userId), getRates()]);
  const statuses = await budgetStatuses(userId, base, rates, now);
  const data = [];
  for (const s of statuses) {
    if (s.state !== "warning" && s.state !== "exceeded") continue;
    const level = s.state === "exceeded" ? 100 : s.alertAt;
    data.push({
      userId,
      type: s.state === "exceeded" ? "BUDGET_EXCEEDED" : "BUDGET_WARNING",
      title: s.state === "exceeded" ? `${s.categoryName} budget exceeded` : `${s.categoryName} budget at ${Math.round(s.percent)}%`,
      message: `You've spent ${money(s.spent, base)} of ${money(s.limit, base)} (${s.period}).`,
      dedupeKey: `budget:${s.id}:${s.windowStart}:${level}`,
    });
  }
  if (!data.length) return 0;
  const res = await prisma.notification.createMany({ data, skipDuplicates: true });
  if (res.count > 0) {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
    if (user) await sendEmailStub(user.email, "Budget alert", data.map((d) => d.title).join("; "));
  }
  return res.count;
}
