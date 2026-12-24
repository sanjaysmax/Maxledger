import { describe, expect, it } from "vitest";
import { validateAppData } from "../data/restore";
import { transactionsSheet } from "../exports/excel";
import type { Transaction } from "../../types";

const base = {
  id: "t1",
  title: "Lunch",
  amount: 120,
  category: "Food",
  type: "expense",
  date: "2026-11-02",
  createdAt: 1,
  updatedAt: 2
};

function restore(transaction: object, category: object) {
  return validateAppData({
    transactions: [transaction],
    pendingPayments: [],
    categories: [{ id: "c1", name: "Food", type: "expense", ...category }],
    accounts: []
  });
}

describe("sub categories survive backup and restore", () => {
  it("keeps the sub category on an entry and the list on a category", () => {
    const result = restore(
      { ...base, subCategory: " Snacks " },
      { subCategories: ["Snacks", "Snacks", " ", 5, "Groceries"] }
    );

    expect(result.data.transactions[0].subCategory).toBe("Snacks");
    expect(result.data.categories[0].subCategories).toEqual(["Snacks", "Groceries"]);
  });

  it("restores an old backup with neither field", () => {
    const result = restore(base, {});

    expect(result.data.transactions).toHaveLength(1);
    expect(result.data.transactions[0].subCategory).toBeUndefined();
    expect(result.data.categories[0].subCategories).toBeUndefined();
  });
});

describe("Excel export", () => {
  it("has a Sub Category column next to Category and keeps amount as money", () => {
    const sheet = transactionsSheet([
      { ...base, subCategory: "Snacks" } as Transaction,
      { ...base, id: "t2" } as Transaction
    ]);

    expect(sheet.headers.slice(3, 6)).toEqual(["Category", "Sub Category", "Amount"]);
    expect(sheet.rows.map(row => [row[3], row[4], row[5]])).toEqual(
      expect.arrayContaining([
        ["Food", "Snacks", 120],
        ["Food", "", 120]
      ])
    );
    expect(sheet.moneyColumns).toEqual([5]);
  });
});
