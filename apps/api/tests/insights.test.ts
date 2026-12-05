import { detectSubscriptions } from "../src/services/insights";

describe("subscription detection", () => {
  const mk = (day: string, amt: number, d = "Netflix") => ({ date: new Date(`${day}T12:00:00Z`), amountBase: -amt, description: d });
  it("finds steady monthly charges and ignores irregular ones", () => {
    const rows = [mk("2026-09-05", 649), mk("2026-10-05", 649), mk("2026-11-05", 649), mk("2026-09-02", 100, "Chai"), mk("2026-09-20", 340, "Chai"), mk("2026-11-30", 90, "Chai")];
    const subs = detectSubscriptions(rows);
    expect(subs).toHaveLength(1);
    expect(subs[0]).toMatchObject({ name: "Netflix", every: "monthly", amount: 649 });
  });
});
