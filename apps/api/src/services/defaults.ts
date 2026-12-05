import type { CategoryType } from "@prisma/client";

export const DEFAULT_CATEGORIES: Array<{ name: string; type: CategoryType; icon: string; color: string }> = [
  { name: "Food", type: "EXPENSE", icon: "🍜", color: "#E4572E" },
  { name: "Groceries", type: "EXPENSE", icon: "🥬", color: "#6BA368" },
  { name: "Transport", type: "EXPENSE", icon: "🚌", color: "#3E7CB1" },
  { name: "Shopping", type: "EXPENSE", icon: "🛍️", color: "#B5446E" },
  { name: "Housing", type: "EXPENSE", icon: "🏠", color: "#7A5C3E" },
  { name: "Utilities", type: "EXPENSE", icon: "💡", color: "#F2B134" },
  { name: "Entertainment", type: "EXPENSE", icon: "🎬", color: "#7B61A8" },
  { name: "Health", type: "EXPENSE", icon: "🩺", color: "#2A9D8F" },
  { name: "Education", type: "EXPENSE", icon: "📚", color: "#264653" },
  { name: "Other", type: "EXPENSE", icon: "🧾", color: "#8D99AE" },
  { name: "Salary", type: "INCOME", icon: "💼", color: "#0E7C66" },
  { name: "Interest", type: "INCOME", icon: "🏦", color: "#4C9F70" },
  { name: "Other Income", type: "INCOME", icon: "✨", color: "#9BC53D" },
];
