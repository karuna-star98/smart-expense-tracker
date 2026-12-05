import { Router } from "express";
import { auth } from "../middleware/auth";
import { asyncHandler } from "../utils";
import { getRates, SUPPORTED_CURRENCIES } from "../lib/currency";
import authRoutes from "./auth";
import categories from "./categories";
import accounts from "./accounts";
import transactions from "./transactions";
import budgets from "./budgets";
import recurring from "./recurring";
import reports from "./reports";
import importRoutes from "./import";
import notifications from "./notifications";

export function buildRoutes(authLimiter: import("express").RequestHandler) {
  const r = Router();
  r.use("/auth", authLimiter, authRoutes);
  r.get("/rates", asyncHandler(async (_req, res) => {
    const t = await getRates();
    const rates = Object.fromEntries(SUPPORTED_CURRENCIES.map((c) => [c, t.rates[c]]));
    res.json({ provider: t.provider, asOf: t.asOf, per: "USD", currencies: SUPPORTED_CURRENCIES, rates });
  }));
  r.use("/categories", auth, categories);
  r.use("/accounts", auth, accounts);
  r.use("/transactions", auth, transactions);
  r.use("/budgets", auth, budgets);
  r.use("/recurring", auth, recurring);
  r.use("/reports", auth, reports);
  r.use("/import", auth, importRoutes);
  r.use("/notifications", auth, notifications);
  return r;
}
