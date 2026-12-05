import { Router } from "express";
import { z } from "zod";
import { prisma } from "../prisma";
import { AppError, asyncHandler, num } from "../utils";
import { currencyCode, getRates, rateBetween } from "../lib/currency";
import { monthStart } from "../lib/period";
import { parseApiDate } from "../lib/dates";
import { budgetStatuses } from "../services/budgets";
import { getUserBase } from "../services/transactions";
import { evaluateBudgetsForUser } from "../services/alerts";

const r = Router();

const schema = z.object({
  categoryId: z.string().min(1).nullish(),
  period: z.enum(["monthly", "weekly"]).default("monthly"),
  amount: z.coerce.number().positive().max(1e10),
  currency: z.string().length(3).transform(currencyCode).optional(),
  startOn: z.string().refine((s) => parseApiDate(s) !== null, "Invalid date").optional(),
  alertAt: z.coerce.number().int().min(1).max(99).default(80),
});

async function status(userId: string) {
  const [base, rates] = await Promise.all([getUserBase(userId), getRates()]);
  return { base, items: await budgetStatuses(userId, base, rates) };
}

r.get("/", asyncHandler(async (req, res) => {
  const { base, items } = await status(req.user!.id);
  res.json({ currency: base, items });
}));

async function validate(userId: string, categoryId: string | null | undefined, period: string, ignoreId?: string) {
  if (categoryId) {
    const cat = await prisma.category.findFirst({ where: { id: categoryId, userId } });
    if (!cat) throw new AppError(400, "Category not found", "bad_category");
    if (cat.type !== "EXPENSE") throw new AppError(400, "Budgets can only target expense categories", "bad_category");
  }
  const dup = await prisma.budget.findFirst({ where: { userId, categoryId: categoryId ?? null, period, ...(ignoreId ? { NOT: { id: ignoreId } } : {}) } });
  if (dup) throw new AppError(409, "A budget for this category and period already exists", "conflict");
}

r.post("/", asyncHandler(async (req, res) => {
  const userId = req.user!.id;
  const body = schema.parse(req.body);
  const base = await getUserBase(userId);
  const currency = body.currency ?? base;
  rateBetween(currency, base, await getRates());
  await validate(userId, body.categoryId, body.period);
  const b = await prisma.budget.create({
    data: {
      userId,
      categoryId: body.categoryId ?? null,
      period: body.period,
      amount: body.amount,
      currency,
      alertAt: body.alertAt,
      startOn: body.startOn ? parseApiDate(body.startOn)! : monthStart(new Date()),
    },
  });
  evaluateBudgetsForUser(userId).catch(() => undefined);
  res.status(201).json({ ...b, amount: num(b.amount) });
}));

r.patch("/:id", asyncHandler(async (req, res) => {
  const userId = req.user!.id;
  const body = schema.partial().parse(req.body);
  const existing = await prisma.budget.findFirst({ where: { id: req.params.id, userId } });
  if (!existing) throw new AppError(404, "Budget not found", "not_found");
  await validate(userId, body.categoryId !== undefined ? body.categoryId : existing.categoryId, body.period ?? existing.period, existing.id);
  if (body.currency) rateBetween(body.currency, "USD", await getRates());
  const b = await prisma.budget.update({
    where: { id: existing.id },
    data: {
      ...(body.categoryId !== undefined ? { categoryId: body.categoryId } : {}),
      ...(body.period ? { period: body.period } : {}),
      ...(body.amount !== undefined ? { amount: body.amount } : {}),
      ...(body.currency ? { currency: body.currency } : {}),
      ...(body.alertAt !== undefined ? { alertAt: body.alertAt } : {}),
      ...(body.startOn ? { startOn: parseApiDate(body.startOn)! } : {}),
    },
  });
  res.json({ ...b, amount: num(b.amount) });
}));

r.delete("/:id", asyncHandler(async (req, res) => {
  const { count } = await prisma.budget.deleteMany({ where: { id: req.params.id, userId: req.user!.id } });
  if (!count) throw new AppError(404, "Budget not found", "not_found");
  res.status(204).end();
}));

export default r;
