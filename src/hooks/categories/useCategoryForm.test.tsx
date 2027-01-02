// @vitest-environment jsdom
// MAX-AUDIT-112: the data can change while an "Are you sure?" box is open.
import { act, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderHook, unmountAll } from "../../testing/render";
import type { Category, Transaction } from "../../types";
import { useCategoryForm } from "./useCategoryForm";

const confirmAction = vi.hoisted(() => vi.fn());
vi.mock("../../services/ui/confirm", () => ({ confirmAction }));

afterEach(unmountAll);

const food: Category = {
  id: "c1",
  name: "Food",
  type: "expense",
  color: "#123456",
  icon: "circle"
};

const entry = (id: string): Transaction => ({
  id,
  title: "Lunch",
  updatedAt: 1,
  type: "expense",
  amount: 100,
  category: "Food",
  date: "2026-01-01",
  createdAt: 1
});

describe("saving a category while the data changes", () => {
  it("asks again and keeps the entry added meanwhile", async () => {
    const answers: ((yes: boolean) => void)[] = [];
    confirmAction.mockImplementation(
      () => new Promise<boolean>(resolve => answers.push(resolve))
    );
    const onChange = vi.fn();
    let sync = (_items: Transaction[]) => {};

    const hook = renderHook(() => {
      const [transactions, setTransactions] = useState([entry("t1")]);
      sync = setTransactions;
      return useCategoryForm({
        editing: food,
        initialType: "expense",
        categories: [food],
        transactions,
        budgets: [],
        recurringEntries: [],
        pendingPayments: [],
        onChange
      });
    });
    const answer = () => act(async () => answers.shift()?.(true));

    act(() => hook.current.patch({ type: "income" }));
    act(() => void hook.current.save());
    act(() => sync([entry("t1"), entry("t2")]));
    await answer();

    expect(onChange).not.toHaveBeenCalled();
    expect(confirmAction.mock.calls[1][0]).toContain("2 transactions");

    await answer();

    expect(onChange.mock.calls[0][1].map((t: Transaction) => t.id)).toEqual(["t1", "t2"]);
  });
});
