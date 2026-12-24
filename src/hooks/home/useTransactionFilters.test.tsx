// @vitest-environment jsdom
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderHook, unmountAll } from "../../testing/render";
import type { Transaction } from "../../types";
import { useTransactionFilters } from "./useTransactionFilters";

afterEach(unmountAll);

const entry = (
  id: string,
  type: "income" | "expense",
  amount: number,
  date: string
): Transaction => ({
  id,
  type,
  title: id,
  amount,
  category: type === "income" ? "Salary" : "Food",
  date,
  createdAt: 1,
  updatedAt: 1
});

const list = [
  entry("pay", "income", 0.1, "2026-01-01"),
  entry("bonus", "income", 0.2, "2026-01-02"),
  entry("lunch", "expense", 50, "2026-01-03")
];

describe("useTransactionFilters", () => {
  it("shows everything, newest first, with exact totals", () => {
    const hook = renderHook(() => useTransactionFilters(list, vi.fn()));

    expect(hook.current.visibleTransactions.map(item => item.id)).toEqual([
      "lunch",
      "bonus",
      "pay"
    ]);
    expect(hook.current.visibleIncome).toBe(0.3);
    expect(hook.current.visibleExpenses).toBe(50);
    expect(hook.current.hasActiveFilters).toBe(false);
  });

  it("filters by type and search, then clears back to the full list", () => {
    const snapshot = vi.fn();
    const hook = renderHook(() => useTransactionFilters(list, snapshot));

    act(() => hook.current.setFilter("income"));
    act(() => hook.current.setSearch("bon"));
    expect(hook.current.visibleTransactions.map(item => item.id)).toEqual(["bonus"]);
    expect(hook.current.hasActiveFilters).toBe(true);

    act(() => hook.current.clearTransactionFilters());
    expect(hook.current.visibleTransactions).toHaveLength(3);
    expect(hook.current.search).toBe("");
    expect(snapshot).toHaveBeenCalledOnce();
  });
});
