// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buttonNamed, click, render, unmountAll } from "../../testing/render";
import type { Budget, Category, Transaction } from "../../types";
import BudgetManager from "./BudgetManager";

const confirmAction = vi.hoisted(() => vi.fn());
vi.mock("../../services/ui/confirm", () => ({ confirmAction }));
vi.mock("../../services/ui/motionPref", () => ({ isReducedMotion: () => true }));

beforeEach(() => {
  // jsdom has no scrolling; the sheet scrolls its error message into view.
  HTMLElement.prototype.scrollIntoView = () => undefined;
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 5, 15));
});
afterEach(() => {
  unmountAll();
  vi.useRealTimers();
});

const category = (id: string, name: string, parentId?: string): Category => ({
  id,
  name,
  parentId,
  type: "expense",
  color: "#000",
  icon: "x"
});
const categories = [category("c1", "Food"), category("c2", "Snacks", "c1")];

const spent: Transaction = {
  id: "t1",
  type: "expense",
  title: "Lunch",
  amount: 120,
  category: "Snacks",
  date: "2026-06-02",
  createdAt: 1,
  updatedAt: 1
};

const food: Budget = { id: "b1", category: "Food", amount: 100, month: "2026-06" };

function open(budgets: Budget[]) {
  const onChange = vi.fn();
  render(
    <BudgetManager
      budgets={budgets}
      categories={categories}
      transactions={[spent]}
      onChange={onChange}
    />
  );
  return onChange;
}

async function save(categoryName: string, amount: string) {
  await click(buttonNamed("Set a budget"));
  document.querySelector<HTMLSelectElement>('[name="category"]')!.value = categoryName;
  document.querySelector<HTMLInputElement>('[name="amount"]')!.value = amount;
  await act(async () => {
    document.querySelector("form")!.requestSubmit();
  });
}

describe("BudgetManager", () => {
  it("counts sub category spending and says when a budget is over", () => {
    open([food]);

    const card = document.querySelector("article")!.textContent;
    expect(card).toContain("Over budget");
    expect(card).toContain("120%");
  });

  it("saves a new budget for the month on screen", async () => {
    const onChange = open([]);

    await save("Food", "900");

    expect(onChange.mock.calls[0][0]).toMatchObject([
      { category: "Food", amount: 900, month: "2026-06" }
    ]);
  });

  it("updates the same month's budget instead of adding a second", async () => {
    const onChange = open([food]);

    await save("Food", "700");

    expect(onChange.mock.calls[0][0]).toHaveLength(1);
    expect(onChange.mock.calls[0][0][0]).toMatchObject({ id: "b1", amount: 700 });
  });

  it("refuses a sub category budget inside a budgeted category", async () => {
    const onChange = open([food]);

    await save("Snacks", "50");

    expect(document.querySelector('[role="alert"]')?.textContent).toContain(
      "already has a budget"
    );
    expect(onChange).not.toHaveBeenCalled();
  });

  it("removes a budget only after the question is accepted", async () => {
    const onChange = open([food]);

    confirmAction.mockResolvedValueOnce(false);
    await click(buttonNamed("Remove Food budget"));
    expect(onChange).not.toHaveBeenCalled();

    confirmAction.mockResolvedValueOnce(true);
    await click(buttonNamed("Remove Food budget"));
    expect(onChange).toHaveBeenCalledWith([]);
  });
});
