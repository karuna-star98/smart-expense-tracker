import { Router } from "express";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { AppError, asyncHandler, num, round2 } from "../utils";
import { currencyCode, getRates } from "../lib/currency";
import { parseApiDate } from "../lib/dates";
import { Categorizer } from "../services/categorizer";
import { assertAccount, getUserBase, resolveCategoryAndType, signed, toBase } from "../services/transactions";
import { evaluateBudgetsForUser } from "../services/alerts";

const r = Router();

const dateStr = z.string().refine((s) => parseApiDate(s) !== null, "Invalid date");
const money = z.coerce.number().refine((n) => Number.isFinite(n) && n !== 0, "Amount must be non-zero").refine((n) => Math.abs(n) <= 1e10, "Amount too large");

const createSchema = z.object({
  amount: money,
  currency: z.string().length(3).transform(currencyCode).optional(),
  description: z.string().trim().max(200).optional(),
  categoryId: z.string().min(1).nullish(),
  accountId: z.string().min(1).nullish(),
  date: dateStr.optional(),
  type: z.enum(["EXPENSE", "INCOME"]).optional(),
  source: z.enum(["manual", "csv", "ocr"]).default("manual"),
});

const include = { category: { select: { id: true, name: true, icon: true, color: true, type: true } }, account: { select: { id: true, name: true } } } as const;

type TxnRow = Prisma.TransactionGetPayload<{ include: typeof include }>;
export const serialize = (t: TxnRow) => ({
  ...t,
  amount: num(t.amount),
  amountBase: num(t.amountBase),
  fxRate: t.fxRate === null ? null : num(t.fxRate),
  type: num(t.amount) < 0 ? "EXPENSE" : "INCOME",
});

const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(100).optional(),
  categoryId: z.string().optional(), // id or "none"
  accountId: z.string().optional(),
  type: z.enum(["EXPENSE", "INCOME"]).optional(),
  from: dateStr.optional(),
  to: dateStr.optional(),
  min: z.coerce.number().min(0).optional(),
  max: z.coerce.number().min(0).optional(),
  sort: z.enum(["date", "amount"]).default("date"),
  order: z.enum(["asc", "desc"]).default("desc"),
});

function buildWhere(userId: string, q: z.infer<typeof listQuery>): Prisma.TransactionWhereInput {
  const and: Prisma.TransactionWhereInput[] = [];
  if (q.q) and.push({ description: { contains: q.q, mode: "insensitive" } });
  if (q.categoryId) and.push(q.categoryId === "none" ? { categoryId: null } : { categoryId: q.categoryId });
  if (q.accountId) and.push({ accountId: q.accountId });
  if (q.type) and.push({ amountBase: q.type === "EXPENSE" ? { lt: 0 } : { gt: 0 } });
  if (q.from || q.to) {
    and.push({
      date: {
        ...(q.from ? { gte: parseApiDate(q.from)! } : {}),
        // inclusive end-of-day for date-only strings
        ...(q.to ? { lt: new Date(parseApiDate(q.to)!.getTime() + 12 * 3600 * 1000 + 1) } : {}),
      },
    });
  }
  if (q.min !== undefined || q.max !== undefined) {
    const lo = q.min ?? 0;
    const hi = q.max ?? 1e12;
    and.push({ OR: [{ amountBase: { gte: lo, lte: hi } }, { amountBase: { lte: -lo, gte: -hi } }] });
  }
  return { userId, AND: and };
}

r.get("/", asyncHandler(async (req, res) => {
  const userId = req.user!.id;
  const q = listQuery.parse(req.query);
  const where = buildWhere(userId, q);
  const orderBy: Prisma.TransactionOrderByWithRelationInput[] =
    q.sort === "amount" ? [{ amountBase: q.order }, { date: "desc" }] : [{ date: q.order }, { createdAt: "desc" }];
  const [items, total, inc, exp] = await Promise.all([
    prisma.transaction.findMany({ where, orderBy, skip: (q.page - 1) * q.size, take: q.size, include }),
    prisma.transaction.count({ where }),
    prisma.transaction.aggregate({ where: { AND: [where, { amountBase: { gt: 0 } }] }, _sum: { amountBase: true } }),
    prisma.transaction.aggregate({ where: { AND: [where, { amountBase: { lt: 0 } }] }, _sum: { amountBase: true } }),
  ]);
  res.json({
    items: items.map(serialize),
    page: q.page,
    size: q.size,
    total,
    pages: Math.max(1, Math.ceil(total / q.size)),
    totals: { income: round2(num(inc._sum.amountBase)), expense: round2(-num(exp._sum.amountBase)) },
  });
}));

const csvCell = (v: unknown) => {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // neutralise spreadsheet formula injection
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

r.get("/export", asyncHandler(async (req, res) => {
  const userId = req.user!.id;
  const q = listQuery.parse({ ...req.query, page: 1, size: 100 });
  const rows = await prisma.transaction.findMany({ where: buildWhere(userId, q), orderBy: { date: "desc" }, take: 50000, include });
  const header = ["date", "description", "category", "account", "type", "amount", "currency", "amount_base"];
  const lines = [header.join(",")].concat(
    rows.map((t) => [t.date.toISOString().slice(0, 10), t.description, t.category?.name, t.account?.name, num(t.amount) < 0 ? "EXPENSE" : "INCOME", num(t.amount), t.currency, num(t.amountBase)].map(csvCell).join(",")),
  );
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="transactions-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send(lines.join("\n"));
}));

r.get("/suggest-category", asyncHandler(async (req, res) => {
  const { description, type } = z.object({ description: z.string().trim().max(200), type: z.enum(["EXPENSE", "INCOME"]).optional() }).parse(req.query);
  const c = await Categorizer.forUser(req.user!.id);
  res.json({ suggestion: c.suggest(description, type) });
}));

r.post("/bulk-delete", asyncHandler(async (req, res) => {
  const { ids } = z.object({ ids: z.array(z.string()).min(1).max(500) }).parse(req.body);
  const { count } = await prisma.transaction.deleteMany({ where: { userId: req.user!.id, id: { in: ids } } });
  res.json({ deleted: count });
}));

r.post("/", asyncHandler(async (req, res) => {
  const userId = req.user!.id;
  const body = createSchema.parse(req.body);
  const [base, rates] = await Promise.all([getUserBase(userId), getRates()]);
  const currency = body.currency ?? base;
  const wantType = body.type ?? (Number(body.amount) < 0 ? "EXPENSE" : undefined);
  await assertAccount(userId, body.accountId);
  const resolved = await resolveCategoryAndType({ userId, description: body.description, categoryId: body.categoryId, type: wantType });
  const amount = signed(Number(body.amount), resolved.type);
  const { amountBase, fxRate } = toBase(amount, currency, base, rates);

  const txn = await prisma.transaction.create({
    data: {
      userId,
      amount,
      currency,
      amountBase,
      fxRate,
      description: body.description || null,
      categoryId: resolved.categoryId,
      accountId: body.accountId || null,
      date: body.date ? parseApiDate(body.date)! : new Date(),
      source: body.source,
      autoCategorized: resolved.auto,
    },
    include,
  });
  if (amount < 0) evaluateBudgetsForUser(userId).catch((e) => console.error("[alerts]", e));
  res.status(201).json(serialize(txn));
}));

r.get("/:id", asyncHandler(async (req, res) => {
  const t = await prisma.transaction.findFirst({ where: { id: req.params.id, userId: req.user!.id }, include });
  if (!t) throw new AppError(404, "Transaction not found", "not_found");
  res.json(serialize(t));
}));

r.patch("/:id", asyncHandler(async (req, res) => {
  const userId = req.user!.id;
  const body = createSchema.partial().parse(req.body);
  const existing = await prisma.transaction.findFirst({ where: { id: req.params.id, userId } });
  if (!existing) throw new AppError(404, "Transaction not found", "not_found");

  const [base, rates] = await Promise.all([getUserBase(userId), getRates()]);
  const currency = body.currency ?? existing.currency;
  const description = body.description !== undefined ? body.description || null : existing.description;
  const existingType = num(existing.amount) < 0 ? "EXPENSE" : "INCOME";
  const wantType = body.type ?? (body.amount !== undefined && Number(body.amount) < 0 ? "EXPENSE" : existingType);
  if (body.accountId !== undefined) await assertAccount(userId, body.accountId);

  let categoryId = existing.categoryId;
  let type = wantType;
  let auto = existing.autoCategorized;
  if (body.categoryId !== undefined && body.categoryId !== null) {
    const r2 = await resolveCategoryAndType({ userId, categoryId: body.categoryId, type: body.type });
    categoryId = r2.categoryId; type = r2.type; auto = false;
  } else if (body.categoryId === null) {
    categoryId = null; auto = false;
  } else if (!existing.categoryId && body.description !== undefined) {
    const r2 = await resolveCategoryAndType({ userId, description, type: body.type });
    categoryId = r2.categoryId; auto = r2.auto; if (!body.type && r2.categoryId) type = r2.type;
  }
  const magnitude = body.amount !== undefined ? Math.abs(Number(body.amount)) : Math.abs(num(existing.amount));
  const amount = signed(magnitude, type);
  const { amountBase, fxRate } = toBase(amount, currency, base, rates);

  const updated = await prisma.transaction.update({
    where: { id: existing.id },
    data: {
      amount, currency, amountBase, fxRate, description, categoryId,
      autoCategorized: auto,
      ...(body.accountId !== undefined ? { accountId: body.accountId } : {}),
      ...(body.date ? { date: parseApiDate(body.date)! } : {}),
    },
    include,
  });
  res.json(serialize(updated));
}));

r.delete("/:id", asyncHandler(async (req, res) => {
  const { count } = await prisma.transaction.deleteMany({ where: { id: req.params.id, userId: req.user!.id } });
  if (!count) throw new AppError(404, "Transaction not found", "not_found");
  res.status(204).end();
}));

export default r;
