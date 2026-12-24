import { describe, expect, it } from "vitest";
import type { Transaction } from "../../types";
import {
  countActiveFilters,
  hasActiveFilters,
  totalsByType,
  type FilterControls
} from "./transactionFilterSummary";

const OFF: FilterControls = {
  search: "",
  type: "all",
  category: "all",
  dateFrom: "",
  dateTo: "",
  amountMin: "",
  amountMax: "",
  sortOrder: "newest"
};

function tx(id: string, type: "income" | "expense", amount: number): Transaction {
  return {
    id,
    title: `Item ${id}`,
    amount,
    category: "Food",
    type,
    date: "2026-12-05",
    createdAt: 1
  } as Transaction;
}

describe("countActiveFilters", () => {
  it("is 0 when every control is at its default", () => {
    expect(countActiveFilters(OFF)).toBe(0);
  });

  it("counts a category, a date range, an amount range and the sort order once each", () => {
    expect(countActiveFilters({ ...OFF, category: "Food" })).toBe(1);
    expect(countActiveFilters({ ...OFF, sortOrder: "oldest" })).toBe(1);
    expect(
      countActiveFilters({
        ...OFF,
        category: "Food",
        dateFrom: "2026-12-01",
        amountMin: "10",
        sortOrder: "oldest"
      })
    ).toBe(4);
  });

  it("counts a date range as one filter whether one or both ends are set", () => {
    expect(countActiveFilters({ ...OFF, dateFrom: "2026-12-01" })).toBe(1);
    expect(countActiveFilters({ ...OFF, dateTo: "2026-12-31" })).toBe(1);
    expect(
      countActiveFilters({ ...OFF, dateFrom: "2026-12-01", dateTo: "2026-12-31" })
    ).toBe(1);
  });

  it("counts an amount range as one filter whether one or both ends are set", () => {
    expect(countActiveFilters({ ...OFF, amountMin: "10" })).toBe(1);
    expect(countActiveFilters({ ...OFF, amountMax: "500" })).toBe(1);
    expect(countActiveFilters({ ...OFF, amountMin: "10", amountMax: "500" })).toBe(1);
  });

  it("does not count the search box or the income/expense chips", () => {
    expect(countActiveFilters({ ...OFF, search: "chai", type: "income" })).toBe(0);
  });
});

describe("hasActiveFilters", () => {
  it("is false when every control is at its default", () => {
    expect(hasActiveFilters(OFF)).toBe(false);
  });

  it("ignores a search that is only spaces", () => {
    expect(hasActiveFilters({ ...OFF, search: "   " })).toBe(false);
  });

  it("is true when any one control is changed", () => {
    expect(hasActiveFilters({ ...OFF, search: "chai" })).toBe(true);
    expect(hasActiveFilters({ ...OFF, type: "income" })).toBe(true);
    expect(hasActiveFilters({ ...OFF, type: "expense" })).toBe(true);
    expect(hasActiveFilters({ ...OFF, category: "Food" })).toBe(true);
    expect(hasActiveFilters({ ...OFF, dateFrom: "2026-12-01" })).toBe(true);
    expect(hasActiveFilters({ ...OFF, dateTo: "2026-12-31" })).toBe(true);
    expect(hasActiveFilters({ ...OFF, amountMin: "10" })).toBe(true);
    expect(hasActiveFilters({ ...OFF, amountMax: "500" })).toBe(true);
  });

  it("does not treat the sort order alone as a filter", () => {
    expect(hasActiveFilters({ ...OFF, sortOrder: "oldest" })).toBe(false);
  });
});

describe("totalsByType", () => {
  it("is zero for an empty list", () => {
    expect(totalsByType([])).toEqual({ income: 0, expenses: 0 });
  });

  it("adds income and expenses separately", () => {
    const list = [
      tx("a", "income", 1000),
      tx("b", "expense", 250),
      tx("c", "income", 500)
    ];

    expect(totalsByType(list)).toEqual({ income: 1500, expenses: 250 });
  });

  it("adds exactly, with no floating point dust", () => {
    const list = [
      tx("a", "income", 0.1),
      tx("b", "income", 0.2),
      tx("c", "expense", 10.1),
      tx("d", "expense", 20.2)
    ];

    expect(totalsByType(list)).toEqual({ income: 0.3, expenses: 30.3 });
  });
});
