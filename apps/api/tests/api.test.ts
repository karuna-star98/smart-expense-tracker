import request from "supertest";
import app from "../src/server";

// These run without a database: they exercise routing, auth guards, validation and error shapes.
describe("API surface (no DB)", () => {
  it("GET /health", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });
  it("sets security headers", async () => {
    const res = await request(app).get("/health");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });
  it.each(["/transactions", "/budgets", "/categories", "/reports/summary", "/accounts", "/recurring", "/notifications", "/auth/me"])("%s requires a token", async (path) => {
    const res = await request(app).get(path);
    expect(res.status).toBe(401);
  });
  it("rejects a garbage token", async () => {
    const res = await request(app).get("/transactions").set("Authorization", "Bearer nope");
    expect(res.status).toBe(401);
  });
  it("validates register input before touching the DB", async () => {
    const res = await request(app).post("/auth/register").send({ email: "not-an-email", password: "123" });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("validation");
  });
  it("validates login input", async () => {
    expect((await request(app).post("/auth/login").send({})).status).toBe(400);
  });
  it("returns JSON 404 for unknown routes", async () => {
    const res = await request(app).get("/nope");
    expect(res.status).toBe(404);
    expect(res.body.code).toBe("not_found");
  });
  it("lists supported currencies", async () => {
    const res = await request(app).get("/rates");
    expect(res.status).toBe(200);
    expect(res.body.rates.INR).toBe(83);
  });
  it("returns a clean error on malformed JSON", async () => {
    const res = await request(app).post("/auth/login").set("Content-Type", "application/json").send("{bad");
    expect(res.status).toBe(400);
  });
});
