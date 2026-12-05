import { detectMapping, normalizeRows, parseAmount, parseCsv } from "../src/lib/csv";
import { parseDateLoose } from "../src/lib/dates";

describe("csv parsing", () => {
  it("handles quotes, escaped quotes, BOM, CRLF and alternate delimiters", () => {
    const rows = parseCsv('\uFEFFDate;Description;Amount\r\n05/03/2025;"Zomato; ""big"" order";250,50\r\n');
    expect(rows).toEqual([["Date", "Description", "Amount"], ["05/03/2025", 'Zomato; "big" order', "250,50"]]);
  });
});

describe("amounts", () => {
  it.each([
    ["1,23,456.78", 123456.78], ["(250.00)", -250], ["₹ 1,200 Dr", -1200], ["500 Cr", 500], ["1.234,56", 1234.56], ["-45", -45], ["12,5", 12.5],
  ])("parses %s", (raw, expected) => expect(parseAmount(raw)).toBe(expected));
  it("returns null for garbage", () => expect(parseAmount("abc")).toBeNull());
});

describe("dates", () => {
  it("handles several formats at noon UTC", () => {
    expect(parseDateLoose("2025-03-05")?.toISOString()).toBe("2025-03-05T12:00:00.000Z");
    expect(parseDateLoose("13/03/2025")?.toISOString()).toBe("2025-03-13T12:00:00.000Z");
    expect(parseDateLoose("06-Mar-2025")?.toISOString()).toBe("2025-03-06T12:00:00.000Z");
    expect(parseDateLoose("03/04/2025", "MDY")?.toISOString()).toBe("2025-03-04T12:00:00.000Z");
    expect(parseDateLoose("31/02/2025")).toBeNull();
  });
});

describe("mapping + normalisation", () => {
  it("auto-detects bank-style headers", () => {
    expect(detectMapping(["Txn Date", "Narration", "Withdrawal Amt.", "Deposit Amt."])).toEqual({ date: "Txn Date", description: "Narration", debit: "Withdrawal Amt.", credit: "Deposit Amt." });
  });
  it("debit/credit columns produce signed amounts", () => {
    const r = normalizeRows(["d", "n", "w", "c"], [["01/02/2025", "ATM", "500", ""], ["02/02/2025", "SALARY", "", "50000"]], { date: "d", description: "n", debit: "w", credit: "c" }, { defaultCurrency: "INR" });
    expect(r.records.map((x) => x.amount)).toEqual([-500, 50000]);
  });
  it("all-positive files are treated as expenses (spec-style CSV)", () => {
    const r = normalizeRows(["date", "description", "amount"], [["2025-03-05", "Coffee", "120"], ["2025-03-06", "Taxi", "300"], ["bad", "x", "1"], ["2025-03-07", "none", ""]], { date: "date", description: "description", amount: "amount" }, { defaultCurrency: "INR" });
    expect(r.assumedAllExpenses).toBe(true);
    expect(r.records.map((x) => x.amount)).toEqual([-120, -300]);
    expect(r.errors).toHaveLength(2);
  });
  it("signed files keep their sign; explicit convention can flip", () => {
    const rows = [["2025-03-05", "Coffee", "-120"], ["2025-03-06", "Pay", "900"]];
    const m = { date: "date", description: "description", amount: "amount" };
    const h = ["date", "description", "amount"];
    expect(normalizeRows(h, rows, m, { defaultCurrency: "INR" }).records.map((x) => x.amount)).toEqual([-120, 900]);
    expect(normalizeRows(h, rows, m, { defaultCurrency: "INR", signConvention: "positiveIsExpense" }).records.map((x) => x.amount)).toEqual([120, -900]);
  });
  it("a type column decides direction", () => {
    const r = normalizeRows(["date", "amount", "type"], [["2025-03-05", "100", "Debit"], ["2025-03-06", "200", "Credit"]], { date: "date", amount: "amount", type: "type" }, { defaultCurrency: "INR" });
    expect(r.records.map((x) => x.amount)).toEqual([-100, 200]);
  });
});
