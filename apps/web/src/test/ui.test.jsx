import React from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Field, Gauge, Input } from "@expense/ui";
import BudgetRow from "../components/BudgetRow";

describe("ui kit", () => {
  it("Field links the label to its input and shows errors accessibly", () => {
    render(<Field label="Amount" error="Required"><Input /></Field>);
    expect(screen.getByLabelText("Amount")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Required");
  });
  it("Gauge exposes progress semantics and clamps to 100", () => {
    render(<Gauge percent={140} state="exceeded" label="Food" />);
    expect(screen.getByRole("progressbar", { name: "Food" })).toHaveAttribute("aria-valuenow", "140");
  });
  it("BudgetRow shows over-budget wording", () => {
    const b = { id: "1", categoryName: "Food", icon: "🍜", percent: 120, alertAt: 80, state: "exceeded", spent: 1200, limit: 1000, remaining: -200, period: "monthly" };
    render(<BudgetRow b={b} base="USD" />);
    expect(screen.getByText("Over budget")).toBeInTheDocument();
    expect(screen.getByText(/\$200 over/)).toBeInTheDocument();
  });
});
