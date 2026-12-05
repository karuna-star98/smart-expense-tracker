import { convert, rateBetween, staticTable } from "../src/lib/currency";
import { budgetWindow, reportRange } from "../src/lib/period";

describe("currency", () => {
  const t = staticTable();
  it("converts through the USD pivot", () => {
    expect(convert(1, "USD", "INR", t)).toBe(83);
    expect(convert(83, "INR", "USD", t)).toBeCloseTo(1, 6);
    expect(rateBetween("INR", "INR", t)).toBe(1);
    expect(convert(100, "EUR", "GBP", t)).toBeCloseTo((100 * 0.79) / 0.92, 6);
  });
  it("rejects unsupported currencies", () => expect(() => rateBetween("XXX", "INR", t)).toThrow(/Unsupported/));
});

describe("periods", () => {
  const now = new Date("2026-12-03T10:00:00Z");
  it("monthly budget = calendar month; future start is upcoming", () => {
    const w = budgetWindow("monthly", new Date("2026-01-01T00:00:00Z"), now);
    expect([w.start.toISOString(), w.end.toISOString(), w.upcoming]).toEqual(["2026-12-01T00:00:00.000Z", "2027-01-01T00:00:00.000Z", false]);
    expect(budgetWindow("monthly", new Date("2027-02-01T00:00:00Z"), now).upcoming).toBe(true);
  });
  it("weekly windows are anchored on startOn", () => {
    const w = budgetWindow("weekly", new Date("2026-11-01T00:00:00Z"), now);
    expect(w.start.toISOString()).toBe("2026-11-29T00:00:00.000Z");
  });
  it("report ranges use Monday weeks", () => {
    expect(reportRange("week", now).current.start.toISOString()).toBe("2026-11-30T00:00:00.000Z");
    expect(reportRange("month", now).previous.start.toISOString()).toBe("2026-11-01T00:00:00.000Z");
    expect(reportRange("year", now).current.end.toISOString()).toBe("2027-01-01T00:00:00.000Z");
  });
});
