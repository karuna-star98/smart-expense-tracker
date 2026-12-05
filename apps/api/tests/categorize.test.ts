import { NaiveBayes, suggestCategory } from "../src/categorize";
import { parseReceiptLines } from "../src/lib/receipt";

describe("rule-based categorisation", () => {
  it("matches spec examples", () => {
    expect(suggestCategory("Uber trip")).toBe("Transport");
    expect(suggestCategory("ZOMATO order #123")).toBe("Food");
    expect(suggestCategory("Monthly rent")).toBe("Housing");
    expect(suggestCategory("Salary credited")).toBe("Salary");
  });
  it("short keywords need word boundaries ('cola' is not 'ola')", () => {
    expect(suggestCategory("Cola can")).toBeNull();
    expect(suggestCategory("OLA ride")).toBe("Transport");
    expect(suggestCategory("current account fee")).toBeNull();
  });
});

describe("naive bayes fallback", () => {
  it("learns from history and abstains when unsure", () => {
    const nb = new NaiveBayes();
    for (let i = 0; i < 6; i++) { nb.train(`Chai point tea ${i}`, "food"); nb.train("Bus ticket city transit", "transport"); }
    expect(nb.predict("chai tea")?.label).toBe("food");
    expect(nb.predict("completely unknown words")).toBeNull();
    expect(new NaiveBayes().predict("chai")).toBeNull();
  });
});

describe("receipt parsing", () => {
  it("extracts items, tax, total and currency", () => {
    const p = parseReceiptLines(["Café Latte - 180.00 INR", "GST - 9.00 INR", "Total - 189.00 INR"]);
    expect(p).toMatchObject({ merchant: "Café Latte", tax: 9, total: 189, currency: "INR", suggestedCategory: "Food" });
  });
});
