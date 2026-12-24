import { describe, expect, it } from "vitest";
import type { AppData, Budget, Category } from "../../types";
import { mergeData } from "./dataMerge";

const NOW = 1_000_000;

function budget(id: string, updatedAt: number, extra: Partial<Budget> = {}): Budget {
  return { id, category: "Snacks", amount: 500, month: "2026-12", updatedAt, ...extra };
}

function data(budgets: Budget[], extra: Partial<AppData> = {}): AppData {
  return {
    transactions: [],
    pendingPayments: [],
    categories: [],
    accounts: [],
    budgets,
    deletedTransactionIds: [],
    ...extra
  };
}

const ids = (merged: AppData) => (merged.budgets || []).map(b => b.id).sort();

describe("mergeData budgets", () => {
  it("keeps the newest of two budgets, whichever phone syncs first", () => {
    const a = data([budget("a", 10, { amount: 500 })]);
    const b = data([budget("b", 20, { amount: 800 })]);

    expect(mergeData(a, b, NOW).budgets).toEqual([b.budgets?.[0]]);
    expect(mergeData(b, a, NOW).budgets).toEqual([b.budgets?.[0]]);
  });

  it("picks the same one on every phone when the times are equal", () => {
    const a = data([budget("a", 10)]);
    const b = data([budget("b", 10)]);

    expect(ids(mergeData(a, b, NOW))).toHaveLength(1);
    expect(ids(mergeData(a, b, NOW))).toEqual(ids(mergeData(b, a, NOW)));
  });

  it("keeps budgets for other months and categories", () => {
    const merged = mergeData(
      data([budget("a", 10)]),
      data([
        budget("month", 20, { month: "2027-01" }),
        budget("category", 20, { category: "Travel" })
      ]),
      NOW
    );

    expect(ids(merged)).toEqual(["a", "category", "month"]);
  });

  it("compares budgets without a month only with each other", () => {
    const merged = mergeData(
      data([budget("old", 10, { month: "" }), budget("dated", 5)]),
      data([budget("new", 20, { month: "" })]),
      NOW
    );

    expect(ids(merged)).toEqual(["dated", "new"]);
  });

  it("applies after a category rename brings two budgets together", () => {
    const category = (name: string, updatedAt: number): Category => ({
      id: "c1",
      name,
      type: "expense",
      color: "#000000",
      icon: "wallet",
      updatedAt
    });
    const merged = mergeData(
      data([budget("renamed", 10, { category: "Dining" })], {
        categories: [category("Dining", 30)]
      }),
      data([budget("stale", 20)], { categories: [category("Snacks", 5)] }),
      NOW
    );

    expect(merged.budgets).toMatchObject([{ id: "stale", category: "Dining" }]);
  });

  it("does not mark the dropped budget as deleted", () => {
    const merged = mergeData(data([budget("a", 10)]), data([budget("b", 20)]), NOW);

    expect(merged.deletedTransactionIds).not.toContain("a");
  });
});
