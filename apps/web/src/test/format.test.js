import { describe, expect, it } from "vitest";
import { money, timeAgo } from "../lib/format";

describe("format", () => {
  it("formats currency with sign handling", () => {
    expect(money(1234.5, "USD")).toBe("$1,235");
    expect(money(-12.5, "USD")).toBe("−$12.50");
    expect(money(12.5, "USD", { sign: true })).toBe("+$12.50");
  });
  it("uses Indian grouping for INR", () => {
    expect(money(1234567, "INR")).toContain("12,34,567");
  });
  it("timeAgo", () => {
    expect(timeAgo(new Date().toISOString())).toBe("just now");
    expect(timeAgo(new Date(Date.now() - 3 * 3600 * 1000).toISOString())).toBe("3h ago");
  });
});
