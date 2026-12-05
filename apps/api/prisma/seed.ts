/* Demo data: `npm run db:seed -w apps/api`  ->  demo@example.com / Demo@1234 */
import bcrypt from "bcryptjs";
import { prisma } from "../src/prisma";
import { DEFAULT_CATEGORIES } from "../src/services/defaults";
import { nextRun } from "../src/lib/recurrence";

const EMAIL = "demo@example.com";

async function main() {
  await prisma.user.deleteMany({ where: { email: EMAIL } });
  const user = await prisma.user.create({
    data: {
      email: EMAIL,
      name: "Demo User",
      currency: "INR",
      password: await bcrypt.hash("Demo@1234", 10),
      categories: { create: DEFAULT_CATEGORIES },
      accounts: { create: [{ name: "Cash", type: "CASH", currency: "INR", openingBalance: 2000 }, { name: "HDFC Savings", type: "BANK", currency: "INR", openingBalance: 85000 }, { name: "Travel Card", type: "CARD", currency: "USD", openingBalance: 300 }] },
    },
    include: { categories: true, accounts: true },
  });
  const cat = (n: string) => user.categories.find((c) => c.name === n)!.id;
  const bank = user.accounts.find((a) => a.name === "HDFC Savings")!.id;
  const now = new Date();
  const rows: Array<{ d: number; m: number; desc: string; amt: number; cat: string; cur?: string }> = [];
  for (let m = 0; m < 4; m++) {
    rows.push({ d: 1, m, desc: "Salary - Acme Corp", amt: 95000, cat: "Salary" });
    rows.push({ d: 2, m, desc: "House rent", amt: -22000, cat: "Housing" });
    rows.push({ d: 5, m, desc: "Netflix", amt: -649, cat: "Entertainment" });
    rows.push({ d: 6, m, desc: "Spotify", amt: -119, cat: "Entertainment" });
    rows.push({ d: 8, m, desc: "Airtel broadband", amt: -1179, cat: "Utilities" });
    for (const [i, g] of [[3, 2350], [10, 1890], [17, 2210], [24, 1760]]) rows.push({ d: i, m, desc: "BigBasket groceries", amt: -g, cat: "Groceries" });
    for (const [i, f] of [[4, 420], [9, 650], [13, 380], [19, 910], [22, 540], [27, 760]]) rows.push({ d: i, m, desc: i % 2 ? "Swiggy order" : "Zomato order", amt: -f - m * 15, cat: "Food" });
    for (const [i, t] of [[3, 240], [7, 180], [12, 310], [18, 150], [25, 420]]) rows.push({ d: i, m, desc: i % 2 ? "Uber ride" : "Ola cab", amt: -t, cat: "Transport" });
    rows.push({ d: 14, m, desc: "Amazon order", amt: -(1800 + m * 350), cat: "Shopping" });
    if (m === 1) rows.push({ d: 20, m, desc: "Apollo pharmacy", amt: -860, cat: "Health" });
  }
  rows.push({ d: 11, m: 0, desc: "Udemy course", amt: -29, cat: "Education", cur: "USD" });
  const data = rows
    .map((r) => ({ r, date: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - r.m, r.d, 12)) }))
    .filter(({ date }) => date <= now)
    .map(({ r, date }) => {
      const cur = r.cur ?? "INR";
      const fx = cur === "USD" ? 83 : 1;
      return { userId: user.id, amount: r.amt, currency: cur, amountBase: Math.round(r.amt * fx * 100) / 100, fxRate: fx, description: r.desc, categoryId: cat(r.cat), accountId: bank, date, source: "manual" };
    });
  await prisma.transaction.createMany({ data });

  await prisma.budget.createMany({
    data: [
      { userId: user.id, categoryId: null, period: "monthly", amount: 60000, currency: "INR", startOn: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)), alertAt: 80 },
      { userId: user.id, categoryId: cat("Food"), period: "monthly", amount: 4000, currency: "INR", startOn: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)), alertAt: 80 },
      { userId: user.id, categoryId: cat("Shopping"), period: "monthly", amount: 3000, currency: "INR", startOn: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)), alertAt: 80 },
    ],
  });
  await prisma.recurringRule.createMany({
    data: [
      { userId: user.id, pattern: "monthly:1", type: "INCOME", amount: 95000, currency: "INR", categoryId: cat("Salary"), accountId: bank, description: "Salary - Acme Corp", nextRun: nextRun("monthly:1", now) },
      { userId: user.id, pattern: "monthly:2", type: "EXPENSE", amount: 22000, currency: "INR", categoryId: cat("Housing"), accountId: bank, description: "House rent", nextRun: nextRun("monthly:2", now) },
      { userId: user.id, pattern: "monthly:5", type: "EXPENSE", amount: 649, currency: "INR", categoryId: cat("Entertainment"), accountId: bank, description: "Netflix", nextRun: nextRun("monthly:5", now) },
    ],
  });
  console.log(`Seeded ${data.length} transactions. Login: ${EMAIL} / Demo@1234`);
}

main().finally(() => prisma.$disconnect());
