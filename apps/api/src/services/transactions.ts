import { createHash } from "crypto";
import type { CategoryType } from "@prisma/client";
import { prisma } from "../prisma";
import { AppError, round2 } from "../utils";
import { rateBetween, type RateTable } from "../lib/currency";
import { Categorizer } from "./categorizer";

export async function getUserBase(userId: string): Promise<string> {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { currency: true } });
  if (!u) throw new AppError(401, "User no longer exists", "unauthorized");
  return u.currency;
}

export function toBase(amountSigned: number, currency: string, base: string, rates: RateTable) {
  const fxRate = rateBetween(currency, base, rates);
  return { fxRate, amountBase: round2(amountSigned * fxRate) };
}

/** Stable key so re-importing the same bank file (or re-running a worker) never duplicates rows. */
export function fingerprint(parts: Array<string | number>): string {
  return createHash("sha1").update(parts.join("|")).digest("hex");
}

export interface ResolveInput {
  userId: string;
  description?: string | null;
  categoryId?: string | null;
  type?: CategoryType;
  categorizer?: Categorizer;
}

/**
 * Decides the final category + sign of a transaction.
 * explicit type > explicit category's type > suggested category's type > EXPENSE
 */
export async function resolveCategoryAndType(input: ResolveInput): Promise<{ categoryId: string | null; type: CategoryType; auto: boolean }> {
  if (input.categoryId) {
    const cat = await prisma.category.findFirst({ where: { id: input.categoryId, userId: input.userId } });
    if (!cat) throw new AppError(400, "Category not found", "bad_category");
    if (input.type && cat.type !== input.type) throw new AppError(400, `Category "${cat.name}" is ${cat.type.toLowerCase()}, not ${input.type.toLowerCase()}`, "category_type_mismatch");
    return { categoryId: cat.id, type: cat.type, auto: false };
  }
  const categorizer = input.categorizer ?? (await Categorizer.forUser(input.userId));
  const s = categorizer.suggest(input.description, input.type);
  if (s) return { categoryId: s.categoryId, type: input.type ?? s.type, auto: true };
  return { categoryId: null, type: input.type ?? "EXPENSE", auto: false };
}

export async function assertAccount(userId: string, accountId?: string | null) {
  if (!accountId) return;
  const acc = await prisma.account.findFirst({ where: { id: accountId, userId }, select: { id: true } });
  if (!acc) throw new AppError(400, "Account not found", "bad_account");
}

export const signed = (amount: number, type: CategoryType) => (type === "EXPENSE" ? -Math.abs(amount) : Math.abs(amount));
