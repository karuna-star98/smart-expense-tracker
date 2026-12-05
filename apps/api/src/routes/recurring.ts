import { Router } from "express";
import { z } from "zod";
import { prisma } from "../prisma";
import { AppError, asyncHandler, num } from "../utils";
import { currencyCode, getRates, rateBetween } from "../lib/currency";
import { isValidPattern, nextRun, upcomingRuns } from "../lib/recurrence";
import { parseApiDate } from "../lib/dates";
import { assertAccount, getUserBase } from "../services/transactions";

const r = Router();

const schema = z.object({
  pattern: z.string().trim().refine(isValidPattern, 'Invalid pattern. Use "daily", "weekly:N", "monthly:N", "yearly:MM-DD" or a 5-field cron'),
  type: z.enum(["EXPENSE", "INCOME"]).default("EXPENSE"),
  amount: z.coerce.number().positive().max(1e10),
  currency: z.string().length(3).transform(currencyCode).optional(),
  categoryId: z.string().min(1).nullish(),
  accountId: z.string().min(1).nullish(),
  description: z.string().trim().max(200).optional(),
  startDate: z.string().refine((s) => parseApiDate(s) !== null, "Invalid date").optional(),
  active: z.boolean().optional(),
});

const view = (rule: { amount: unknown; pattern: string; nextRun: Date; active: boolean } & Record<string, unknown>) => ({
  ...rule,
  amount: num(rule.amount),
  upcoming: rule.active ? upcomingRuns(rule.pattern, 3, new Date(rule.nextRun.getTime() - 1)).map((d) => d.toISOString()) : [],
});

const include = { category: { select: { id: true, name: true, icon: true } }, account: { select: { id: true, name: true } } } as const;

r.get("/", asyncHandler(async (req, res) => {
  const rules = await prisma.recurringRule.findMany({ where: { userId: req.user!.id }, orderBy: [{ active: "desc" }, { nextRun: "asc" }], include });
  res.json(rules.map(view));
}));

async function checkRefs(userId: string, categoryId?: string | null, accountId?: string | null, type?: "EXPENSE" | "INCOME") {
  if (categoryId) {
    const c = await prisma.category.findFirst({ where: { id: categoryId, userId } });
    if (!c) throw new AppError(400, "Category not found", "bad_category");
    if (type && c.type !== type) throw new AppError(400, "Category type does not match the rule type", "category_type_mismatch");
  }
  await assertAccount(userId, accountId);
}

r.post("/", asyncHandler(async (req, res) => {
  const userId = req.user!.id;
  const body = schema.parse(req.body);
  const base = await getUserBase(userId);
  const currency = body.currency ?? base;
  rateBetween(currency, base, await getRates());
  await checkRefs(userId, body.categoryId, body.accountId, body.type);
  const from = body.startDate ? new Date(parseApiDate(body.startDate)!.getTime() - 1) : new Date();
  const rule = await prisma.recurringRule.create({
    data: {
      userId,
      pattern: body.pattern,
      type: body.type,
      amount: body.amount,
      currency,
      categoryId: body.categoryId ?? null,
      accountId: body.accountId ?? null,
      description: body.description,
      nextRun: nextRun(body.pattern, from),
    },
    include,
  });
  res.status(201).json(view(rule));
}));

r.patch("/:id", asyncHandler(async (req, res) => {
  const userId = req.user!.id;
  const body = schema.partial().parse(req.body);
  const existing = await prisma.recurringRule.findFirst({ where: { id: req.params.id, userId } });
  if (!existing) throw new AppError(404, "Recurring rule not found", "not_found");
  await checkRefs(userId, body.categoryId, body.accountId, body.type ?? existing.type);
  const patternChanged = body.pattern && body.pattern !== existing.pattern;
  const reactivated = body.active === true && !existing.active;
  const rule = await prisma.recurringRule.update({
    where: { id: existing.id },
    data: {
      ...(body.pattern ? { pattern: body.pattern } : {}),
      ...(body.type ? { type: body.type } : {}),
      ...(body.amount !== undefined ? { amount: body.amount } : {}),
      ...(body.currency ? { currency: body.currency } : {}),
      ...(body.categoryId !== undefined ? { categoryId: body.categoryId } : {}),
      ...(body.accountId !== undefined ? { accountId: body.accountId } : {}),
      ...(body.description !== undefined ? { description: body.description } : {}),
      ...(body.active !== undefined ? { active: body.active } : {}),
      ...(patternChanged || reactivated ? { nextRun: nextRun(body.pattern ?? existing.pattern, new Date()) } : {}),
    },
    include,
  });
  res.json(view(rule));
}));

r.delete("/:id", asyncHandler(async (req, res) => {
  const { count } = await prisma.recurringRule.deleteMany({ where: { id: req.params.id, userId: req.user!.id } });
  if (!count) throw new AppError(404, "Recurring rule not found", "not_found");
  res.status(204).end();
}));

export default r;
