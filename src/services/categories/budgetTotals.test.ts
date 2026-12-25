import { describe, expect, it } from "vitest";
import type { Budget, Category, Transaction } from "../../types";
import { budgetsSheet } from "../exports/excel";
import { buildRecommendations } from "../insights/recommendations";
import { buildCalendarEntries } from "../planner/financialCalendar";
import { buildPlannerReminderPlan } from "../planner/plannerReminders";

// Every place that reports what a budget has used must match the Budgets tab.

const categories = [
  { id: "food", name: "Food", type: "expense" },
  { id: "snacks", name: "Snacks", type: "expense", parentId: "food" },
  { id: "travel", name: "Travel", type: "expense" }
] as Category[];

const spend = (id: string, category: string, amount: number) =>
  ({
    id,
    type: "expense",
    category,
    amount,
    title: id,
    date: "2026-06-10"
  }) as Transaction;

// Food 100.10 + Snacks 800.20 = 900.30. All spending = 950.30.
const transactions = [
  spend("a", "Food", 100.1),
  spend("b", "Snacks", 800.2),
  spend("c", "Travel", 50)
];

const budget = (category: string) =>
  ({ id: category, category, amount: 1000, month: "2026-06" }) as Budget;

describe.each([
  ["Food", 900.3, "900.3", "90%"],
  ["Overall", 950.3, "950.3", "95%"]
])("spending against the %s budget", (name, spent, text, percent) => {
  const budgets = [budget(name)];

  it("is right in the Excel export", () => {
    const [row] = budgetsSheet(budgets, transactions, categories).rows;

    expect(row[3]).toBe(spent);
  });

  it("is right in the financial calendar", () => {
    const [entry] = buildCalendarEntries(
      {
        categories,
        budgets,
        transactions,
        pendingPayments: [],
        recurringEntries: [],
        cashDistributions: [],
        deletedTransactionIds: []
      },
      { from: "2026-06-30", to: "2026-06-30", today: "2026-06-15" }
    ).filter(item => item.kind === "budget");

    expect(entry.detail).toContain(text);
    expect(entry.detail).toContain(percent);
  });

  it("is right in the budget reminder", () => {
    const [reminder] = buildPlannerReminderPlan(
      { categories, budgets, transactions },
      new Date(2026, 5, 15, 8)
    );

    expect(reminder.body).toContain(text);
    expect(reminder.body).toContain(percent);
  });

  it("is right in the insights", () => {
    const found = buildRecommendations(
      { categories, budgets, transactions, pendingPayments: [] },
      "2026-06-15"
    ).find(item => item.id === `budget:${name}`);

    expect(found?.amount).toBe(name === "Food" ? 99.7 : 49.7);
  });
});
