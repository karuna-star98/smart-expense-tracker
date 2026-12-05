import { isValidPattern, nextRun, upcomingRuns } from "../src/lib/recurrence";

const from = new Date("2026-12-03T10:00:00Z");

describe("recurrence", () => {
  it("monthly:N lands on the day and clamps short months", () => {
    expect(nextRun("monthly:1", from).toISOString()).toBe("2027-01-01T09:00:00.000Z");
    expect(nextRun("monthly:31", new Date("2026-01-31T10:00:00Z")).toISOString()).toBe("2026-02-28T09:00:00.000Z");
  });
  it("supports daily, weekly and yearly shorthands", () => {
    expect(nextRun("daily", from).toISOString()).toBe("2026-12-04T09:00:00.000Z");
    expect(nextRun("weekly:1", from).toISOString()).toBe("2026-12-07T09:00:00.000Z");
    expect(nextRun("yearly:02-29", from).toISOString()).toBe("2028-02-29T09:00:00.000Z");
  });
  it("supports 5-field cron (spec example '0 9 1 * *')", () => {
    expect(nextRun("0 9 1 * *", from).toISOString()).toBe("2027-01-01T09:00:00.000Z");
    expect(nextRun("*/15 * * * *", from).toISOString()).toBe("2026-12-03T10:15:00.000Z");
  });
  it("is strictly after the reference instant", () => {
    const on = new Date("2027-01-01T09:00:00Z");
    expect(nextRun("monthly:1", on).toISOString()).toBe("2027-02-01T09:00:00.000Z");
  });
  it("returns consecutive runs", () => {
    expect(upcomingRuns("monthly:15", 3, from).map((d) => d.toISOString().slice(0, 10))).toEqual(["2026-12-15", "2027-01-15", "2027-02-15"]);
  });
  it("rejects invalid patterns", () => {
    for (const p of ["", "bad", "0 9 32 * *", "60 * * * *", "monthly:0", "weekly:9"]) expect(isValidPattern(p)).toBe(false);
  });
});
