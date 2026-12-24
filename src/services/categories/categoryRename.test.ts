import { describe, expect, it } from "vitest";
import { renameCategoryEverywhere } from "./categoryRename";
import type { Budget, PendingPayment, RecurringEntry, Transaction } from "../../types";

const txn = (over: Partial<Transaction>): Transaction =>
  ({
    id: "t",
    type: "expense",
    amount: 100,
    category: "Food",
    date: "2026-01-01",
    createdAt: 1,
    updatedAt: 1,
    ...over
  }) as Transaction;

const recurring = (over: Partial<RecurringEntry>): RecurringEntry => ({
  id: "r",
  name: "Lunch",
  type: "expense",
  amount: 100,
  category: "Food",
  frequency: "monthly",
  startDate: "2026-01-01",
  mode: "automatic",
  status: "active",
  nextDueDate: "2026-02-01",
  createdAt: 1,
  updatedAt: 1,
  ...over
});

const pending = (over: Partial<PendingPayment>): PendingPayment =>
  ({
    id: "p",
    customerName: "Asha",
    expectedAmount: 500,
    expectedDate: "",
    category: "Events",
    status: "pending",
    receipts: [],
    createdAt: 1,
    updatedAt: 1,
    ...over
  }) as PendingPayment;

const budget = (over: Partial<Budget>): Budget =>
  ({ id: "b", category: "Food", amount: 1000, updatedAt: 1, ...over }) as Budget;

const base = {
  transactions: [] as Transaction[],
  budgets: [] as Budget[],
  recurringEntries: [] as RecurringEntry[],
  pendingPayments: [] as PendingPayment[],
  now: 99
};

describe("renameCategoryEverywhere", () => {
  it("renames the category on recurring entries of the same type", () => {
    const result = renameCategoryEverywhere({
      ...base,
      old: { name: "Food", type: "expense" },
      next: { name: "Meals", type: "expense" },
      recurringEntries: [
        recurring({ id: "r1", category: "Food" }),
        recurring({ id: "r2", category: "Rent" }),
        recurring({ id: "r3", category: "Food", type: "income" })
      ]
    });

    expect(result.recurringEntries.map(r => r.category)).toEqual([
      "Meals",
      "Rent",
      "Food"
    ]);
    expect(result.recurringEntries[0].updatedAt).toBe(99);
    expect(result.recurringEntries[1].updatedAt).toBe(1);
    expect(result.recurringEntries[2].updatedAt).toBe(1);
  });

  it("renames the income category on pending payments", () => {
    const result = renameCategoryEverywhere({
      ...base,
      old: { name: "Events", type: "income" },
      next: { name: "Shows", type: "income" },
      pendingPayments: [
        pending({ id: "p1", category: "Events" }),
        pending({ id: "p2", category: "Other" }),
        pending({ id: "p3", category: undefined })
      ]
    });

    expect(result.pendingPayments.map(p => p.category)).toEqual([
      "Shows",
      "Other",
      undefined
    ]);
    expect(result.pendingPayments[0].updatedAt).toBe(99);
    expect(result.pendingPayments[1].updatedAt).toBe(1);
  });

  it("leaves pending payments alone when an expense category is renamed", () => {
    const result = renameCategoryEverywhere({
      ...base,
      old: { name: "Events", type: "expense" },
      next: { name: "Shows", type: "expense" },
      pendingPayments: [pending({ category: "Events" })]
    });

    expect(result.pendingPayments[0].category).toBe("Events");
  });

  it("still renames transactions and budgets", () => {
    const result = renameCategoryEverywhere({
      ...base,
      old: { name: "Food", type: "expense" },
      next: { name: "Meals", type: "expense" },
      transactions: [
        txn({ id: "a", category: "Food" }),
        txn({ id: "b", category: "Food", type: "income" })
      ],
      budgets: [budget({ category: "Food" }), budget({ id: "b2", category: "Rent" })]
    });

    expect(result.transactions.map(t => t.category)).toEqual(["Meals", "Food"]);
    expect(result.budgets.map(b => b.category)).toEqual(["Meals", "Rent"]);
  });

  it("changes nothing when only the colour or emoji changed", () => {
    const input = {
      ...base,
      old: { name: "Food", type: "expense" as const },
      next: { name: "Food", type: "expense" as const },
      transactions: [txn({})],
      recurringEntries: [recurring({})],
      pendingPayments: [pending({ category: "Food" })],
      budgets: [budget({})]
    };

    const result = renameCategoryEverywhere(input);

    expect(result.transactions).toEqual(input.transactions);
    expect(result.recurringEntries).toEqual(input.recurringEntries);
    expect(result.pendingPayments).toEqual(input.pendingPayments);
    expect(result.budgets).toEqual(input.budgets);
  });

  it("moves recurring entries to the new type when the type changes", () => {
    const result = renameCategoryEverywhere({
      ...base,
      old: { name: "Gifts", type: "expense" },
      next: { name: "Gifts", type: "income" },
      recurringEntries: [recurring({ category: "Gifts" })]
    });

    expect(result.recurringEntries[0]).toMatchObject({
      category: "Gifts",
      type: "income",
      updatedAt: 99
    });
  });
});
