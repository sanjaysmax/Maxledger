import { describe, expect, it } from "vitest";
import type { AppData, Category, PendingPayment, Transaction } from "../../types";
import { mergeData } from "./dataMerge";

const NOW = 1_000_000;

function cat(name: string, updatedAt: number, extra: Partial<Category> = {}): Category {
  return {
    id: "c1",
    name,
    type: "expense",
    color: "#000000",
    icon: "wallet",
    updatedAt,
    ...extra
  };
}

function tx(id: string, category: string, extra: Partial<Transaction> = {}): Transaction {
  return {
    id,
    title: id,
    amount: 100,
    category,
    type: "expense",
    date: "2026-12-01",
    createdAt: 20,
    updatedAt: 20,
    ...extra
  };
}

function data(extra: Partial<AppData>): AppData {
  return {
    transactions: [],
    pendingPayments: [],
    categories: [],
    accounts: [],
    budgets: [],
    deletedTransactionIds: [],
    ...extra
  };
}

const categoryOf = (merged: AppData, id: string) =>
  merged.transactions.find(t => t.id === id)?.category;

const renamed = data({ categories: [cat("Dining", 30)] });

describe("mergeData after a category rename", () => {
  const stale = data({
    categories: [cat("Snacks", 10)],
    transactions: [tx("new", "Snacks")]
  });

  it("files the other phone's entry under the new name, in either order", () => {
    expect(categoryOf(mergeData(renamed, stale, NOW), "new")).toBe("Dining");
    expect(categoryOf(mergeData(stale, renamed, NOW), "new")).toBe("Dining");
  });

  it("keeps the new name when an old copy of the entry arrives again", () => {
    const merged = mergeData(renamed, stale, NOW);

    expect(categoryOf(mergeData(merged, stale, NOW), "new")).toBe("Dining");
    expect(
      categoryOf(mergeData(merged, data({ ...stale, categories: [] }), NOW), "new")
    ).toBe("Dining");
  });

  it("lets a later real edit of the entry still win", () => {
    const merged = mergeData(renamed, stale, NOW);
    const edited = data({
      categories: [cat("Snacks", 10)],
      transactions: [tx("new", "Snacks", { amount: 250, updatedAt: 25 })]
    });
    const result = mergeData(merged, edited, NOW);

    expect(result.transactions[0]).toMatchObject({ amount: 250, category: "Dining" });
  });

  it("follows budgets, recurring entries and pending payments", () => {
    const expense = mergeData(
      renamed,
      data({
        categories: [cat("Snacks", 10)],
        budgets: [{ id: "b", category: "Snacks", amount: 500, month: "2026-12" }],
        recurringEntries: [
          {
            id: "r",
            name: "Lunch",
            type: "expense",
            amount: 50,
            category: "Snacks",
            frequency: "monthly",
            startDate: "2026-12-01",
            mode: "confirm",
            status: "active",
            createdAt: 1,
            updatedAt: 1
          } as unknown as NonNullable<AppData["recurringEntries"]>[number]
        ]
      }),
      NOW
    );

    expect(expense.budgets?.[0].category).toBe("Dining");
    expect(expense.recurringEntries?.[0].category).toBe("Dining");

    const income = mergeData(
      data({ categories: [cat("Gigs", 30, { type: "income" })] }),
      data({
        categories: [cat("Shows", 10, { type: "income" })],
        pendingPayments: [
          {
            id: "p",
            category: "Shows",
            expectedAmount: 800,
            expectedDate: "",
            receipts: [],
            createdAt: 1,
            updatedAt: 1
          } as unknown as PendingPayment
        ]
      }),
      NOW
    );

    expect(income.pendingPayments[0].category).toBe("Gigs");
  });

  it("works for a sub category", () => {
    const main = cat("Home", 5, { id: "main" });
    const merged = mergeData(
      data({ categories: [main, cat("Power", 30, { parentId: "main" })] }),
      data({
        categories: [main, cat("Electricity", 10, { parentId: "main" })],
        transactions: [tx("new", "Electricity")]
      }),
      NOW
    );

    expect(categoryOf(merged, "new")).toBe("Power");
  });

  it("leaves entries alone when another category now uses the old name", () => {
    const merged = mergeData(
      data({ categories: [cat("Dining", 30), cat("Snacks", 30, { id: "c2" })] }),
      stale,
      NOW
    );

    expect(categoryOf(merged, "new")).toBe("Snacks");
  });

  it("leaves other types and similar names alone", () => {
    const merged = mergeData(
      renamed,
      data({
        categories: [cat("Snacks", 10)],
        transactions: [
          tx("income", "Snacks", { type: "income" }),
          tx("similar", "Fast Snacks")
        ]
      }),
      NOW
    );

    expect(categoryOf(merged, "income")).toBe("Snacks");
    expect(categoryOf(merged, "similar")).toBe("Fast Snacks");
  });

  it("works for a renamed built-in category", () => {
    const builtIn = { id: "expense-food" };
    const merged = mergeData(
      data({ categories: [cat("Dining", 30, builtIn)] }),
      data({
        categories: [cat("Food", 10, builtIn)],
        transactions: [tx("new", "Food")]
      }),
      NOW
    );

    expect(categoryOf(merged, "new")).toBe("Dining");
  });
});
