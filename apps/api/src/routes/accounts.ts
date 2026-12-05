import { Router } from "express";
import { z } from "zod";
import { prisma } from "../prisma";
import { AppError, asyncHandler, num, round2 } from "../utils";
import { convert, currencyCode, getRates, rateBetween } from "../lib/currency";
import { getUserBase } from "../services/transactions";

const r = Router();

const schema = z.object({
  name: z.string().trim().min(1).max(60),
  type: z.enum(["CASH", "BANK", "CARD", "WALLET"]).default("BANK"),
  currency: z.string().length(3).transform(currencyCode).optional(),
  openingBalance: z.coerce.number().min(-1e10).max(1e10).default(0),
});

r.get("/", asyncHandler(async (req, res) => {
  const userId = req.user!.id;
  const [base, rates, accounts, sums] = await Promise.all([
    getUserBase(userId),
    getRates(),
    prisma.account.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
    prisma.transaction.groupBy({ by: ["accountId"], where: { userId, accountId: { not: null } }, _sum: { amountBase: true } }),
  ]);
  const sumBy = new Map(sums.map((s) => [s.accountId, num(s._sum.amountBase)]));
  const items = accounts.map((a) => ({
    ...a,
    openingBalance: num(a.openingBalance),
    balance: round2(convert(num(a.openingBalance), a.currency, base, rates) + (sumBy.get(a.id) ?? 0)), // in base currency
  }));
  res.json({ currency: base, items, netWorth: round2(items.reduce((a, i) => a + i.balance, 0)) });
}));

r.post("/", asyncHandler(async (req, res) => {
  const body = schema.parse(req.body);
  const base = await getUserBase(req.user!.id);
  const currency = body.currency ?? base;
  rateBetween(currency, base, await getRates());
  const acc = await prisma.account.create({ data: { ...body, currency, userId: req.user!.id } });
  res.status(201).json({ ...acc, openingBalance: num(acc.openingBalance) });
}));

r.patch("/:id", asyncHandler(async (req, res) => {
  const body = schema.partial().parse(req.body);
  const { count } = await prisma.account.updateMany({ where: { id: req.params.id, userId: req.user!.id }, data: body });
  if (!count) throw new AppError(404, "Account not found", "not_found");
  const acc = await prisma.account.findUnique({ where: { id: req.params.id } });
  res.json({ ...acc, openingBalance: num(acc?.openingBalance) });
}));

r.delete("/:id", asyncHandler(async (req, res) => {
  const { count } = await prisma.account.deleteMany({ where: { id: req.params.id, userId: req.user!.id } });
  if (!count) throw new AppError(404, "Account not found", "not_found");
  res.status(204).end();
}));

export default r;
