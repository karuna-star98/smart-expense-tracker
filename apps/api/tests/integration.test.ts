import request from "supertest";
import app from "../src/server";
import { prisma } from "../src/prisma";
import { runDueRecurring } from "../src/services/recurring";

// Full-stack flow against a real PostgreSQL. Enabled when TEST_DATABASE_URL is set
// (CI provides one; locally: `TEST_DATABASE_URL=... npx prisma db push && npm test`).
const d = process.env.TEST_DATABASE_URL ? describe : describe.skip;

d("end-to-end flow", () => {
  const email = `it_${Date.now()}@example.com`;
  let token = "";
  const authz = () => ({ Authorization: `Bearer ${token}` });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email } });
    await prisma.$disconnect();
  });

  it("registers, seeds default categories and logs in", async () => {
    const reg = await request(app).post("/auth/register").send({ email, password: "Passw0rd!", name: "IT", currency: "INR" });
    expect(reg.status).toBe(201);
    token = reg.body.token;
    expect((await request(app).post("/auth/register").send({ email, password: "Passw0rd!" })).status).toBe(409);
    expect((await request(app).post("/auth/login").send({ email, password: "wrong-pass" })).status).toBe(401);
    expect((await request(app).post("/auth/login").send({ email, password: "Passw0rd!" })).status).toBe(200);
    const cats = await request(app).get("/categories").set(authz());
    expect(cats.body.length).toBeGreaterThan(5);
  });

  it("auto-categorises, converts currency and signs amounts", async () => {
    const a = await request(app).post("/transactions").set(authz()).send({ amount: 250, description: "Uber to airport", date: "2026-12-02" });
    expect(a.status).toBe(201);
    expect(a.body.category.name).toBe("Transport");
    expect(a.body.amount).toBe(-250);
    expect(a.body.autoCategorized).toBe(true);
    const b = await request(app).post("/transactions").set(authz()).send({ amount: 10, currency: "USD", description: "Salary bonus", type: "INCOME" });
    expect(b.body.amountBase).toBe(830);
    expect(b.body.amount).toBe(10);
  });

  it("budgets raise a warning notification at 80% and a summary reflects spend", async () => {
    const cats = (await request(app).get("/categories").set(authz())).body as Array<{ id: string; name: string }>;
    const food = cats.find((c) => c.name === "Food")!.id;
    expect((await request(app).post("/budgets").set(authz()).send({ categoryId: food, amount: 1000, period: "monthly" })).status).toBe(201);
    expect((await request(app).post("/budgets").set(authz()).send({ categoryId: food, amount: 500, period: "monthly" })).status).toBe(409);
    await request(app).post("/transactions").set(authz()).send({ amount: 850, categoryId: food, description: "Dinner" });
    await new Promise((r) => setTimeout(r, 400));
    const notes = await request(app).get("/notifications").set(authz());
    expect(notes.body.items.some((n: { type: string }) => n.type === "BUDGET_WARNING")).toBe(true);
    const sum = await request(app).get("/reports/summary?period=month").set(authz());
    expect(sum.body.monthSpend).toBeGreaterThanOrEqual(850);
    const burn = await request(app).get("/reports/budget-burn").set(authz());
    expect(burn.body.items[0].percent).toBeGreaterThanOrEqual(80);
  });

  it("imports CSV idempotently", async () => {
    const csv = "date,description,amount,currency\n2026-11-01,Swiggy lunch,320,INR\n2026-11-02,Netflix,649,INR\n2026-11-02,Netflix,649,INR\nbad,x,1,INR\n";
    const first = await request(app).post("/import/csv").set(authz()).attach("file", Buffer.from(csv), "t.csv");
    expect(first.status).toBe(201);
    expect(first.body).toMatchObject({ imported: 3, failed: 1 });
    const again = await request(app).post("/import/csv").set(authz()).attach("file", Buffer.from(csv), "t.csv");
    expect(again.body.imported).toBe(0);
    expect(again.body.duplicates).toBe(3);
  });

  it("recurring rules post once per occurrence", async () => {
    const rule = await request(app).post("/recurring").set(authz()).send({ pattern: "monthly:1", amount: 500, description: "Gym", startDate: "2026-10-01" });
    expect(rule.status).toBe(201);
    const run1 = await runDueRecurring(new Date("2026-12-03T12:00:00Z"));
    expect(run1.posted).toBeGreaterThanOrEqual(3); // Oct 1, Nov 1, Dec 1
    const run2 = await runDueRecurring(new Date("2026-12-03T12:00:00Z"));
    expect(run2.posted).toBe(0);
  });

  it("isolates data between users", async () => {
    const other = await request(app).post("/auth/register").send({ email: `o_${email}`, password: "Passw0rd!" });
    const list = await request(app).get("/transactions").set({ Authorization: `Bearer ${other.body.token}` });
    expect(list.body.total).toBe(0);
    await prisma.user.deleteMany({ where: { email: `o_${email}` } });
  });
});
