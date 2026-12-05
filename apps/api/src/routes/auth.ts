import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../prisma";
import { auth, signToken } from "../middleware/auth";
import { AppError, asyncHandler } from "../utils";
import { DEFAULT_CATEGORIES } from "../services/defaults";
import { currencyCode, getRates, rateBetween } from "../lib/currency";

const r = Router();

const currency = z.string().length(3).transform(currencyCode);
const registerSchema = z.object({
  email: z.string().email().max(254).transform((e) => e.toLowerCase().trim()),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
  name: z.string().trim().min(1).max(80).optional(),
  currency: currency.optional(),
});
const loginSchema = z.object({ email: z.string().email().transform((e) => e.toLowerCase().trim()), password: z.string().min(1) });

const DUMMY_HASH = "$2a$10$CwTycUXWue0Thq9StjUM0uJ8.2o3rPZ3w2mUrYk1c8qk5J3V2e1sK";

const dto = (u: { id: string; email: string; name: string | null; currency: string }) => ({ id: u.id, email: u.email, name: u.name, currency: u.currency });

r.post("/register", asyncHandler(async (req, res) => {
  const body = registerSchema.parse(req.body);
  const cur = body.currency ?? "INR";
  rateBetween(cur, "USD", await getRates()); // validates currency
  const exists = await prisma.user.findUnique({ where: { email: body.email }, select: { id: true } });
  if (exists) throw new AppError(409, "Email already registered", "email_taken");
  const user = await prisma.user.create({
    data: {
      email: body.email,
      password: await bcrypt.hash(body.password, 10),
      name: body.name,
      currency: cur,
      categories: { create: DEFAULT_CATEGORIES },
      accounts: { create: [{ name: "Cash", type: "CASH", currency: cur }] },
    },
  });
  res.status(201).json({ token: signToken(user), user: dto(user) });
}));

r.post("/login", asyncHandler(async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const user = await prisma.user.findUnique({ where: { email } });
  const ok = await bcrypt.compare(password, user?.password ?? DUMMY_HASH); // constant-ish time
  if (!user || !ok) throw new AppError(401, "Invalid email or password", "bad_credentials");
  res.json({ token: signToken(user), user: dto(user) });
}));

r.get("/me", auth, asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
  if (!user) throw new AppError(401, "User no longer exists", "unauthorized");
  res.json({ user: dto(user) });
}));

r.patch("/me", auth, asyncHandler(async (req, res) => {
  const body = z.object({ name: z.string().trim().min(1).max(80).optional(), currency: currency.optional() }).parse(req.body);
  const userId = req.user!.id;
  const current = await prisma.user.findUnique({ where: { id: userId } });
  if (!current) throw new AppError(401, "User no longer exists", "unauthorized");

  if (body.currency && body.currency !== current.currency) {
    // Re-express every historical transaction in the new base currency.
    const rates = await getRates();
    const currencies = await prisma.transaction.findMany({ where: { userId }, distinct: ["currency"], select: { currency: true } });
    const ops = currencies.map((c) => {
      const rate = String(rateBetween(c.currency, body.currency!, rates));
      return prisma.$executeRaw`UPDATE "Transaction" SET "amountBase" = ROUND("amount" * ${rate}::numeric, 2), "fxRate" = ${rate}::numeric WHERE "userId" = ${userId} AND "currency" = ${c.currency}`;
    });
    await prisma.$transaction(ops);
  }
  const user = await prisma.user.update({ where: { id: userId }, data: { name: body.name, currency: body.currency } });
  res.json({ user: dto(user) });
}));

r.post("/change-password", auth, asyncHandler(async (req, res) => {
  const body = z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(8).max(128) }).parse(req.body);
  const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
  if (!user || !(await bcrypt.compare(body.currentPassword, user.password))) throw new AppError(400, "Current password is incorrect", "bad_credentials");
  await prisma.user.update({ where: { id: user.id }, data: { password: await bcrypt.hash(body.newPassword, 10) } });
  res.json({ ok: true });
}));

export default r;
