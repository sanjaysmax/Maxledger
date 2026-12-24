// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buttonNamed, click, render, type, unmountAll } from "../../testing/render";
import type { Category, Transaction } from "../../types";
import CategorySheet from "./CategorySheet";

const confirmAction = vi.hoisted(() => vi.fn());
vi.mock("../../services/ui/confirm", () => ({ confirmAction }));
vi.mock("../../services/ui/motionPref", () => ({ isReducedMotion: () => true }));

beforeEach(() => {
  // jsdom has no scrolling; the sheet scrolls its error message into view.
  HTMLElement.prototype.scrollIntoView = () => undefined;
});
afterEach(unmountAll);

const category = (id: string, name: string, extra: object = {}): Category => ({
  id,
  name,
  type: "expense",
  color: id === "c1" ? "#91A86B" : "#6D9CC8",
  icon: "circle",
  ...extra
});
const food = category("c1", "Food", { subCategories: ["Tea"] });
const categories = [food, category("c2", "Travel")];

const lunch: Transaction = {
  id: "t1",
  type: "expense",
  title: "Lunch",
  amount: 120,
  category: "Food",
  subCategory: "Tea",
  date: "2026-06-02",
  createdAt: 1,
  updatedAt: 1
};

function open(editing: Category | null = food) {
  const onChange = vi.fn();
  render(
    <CategorySheet
      editing={editing}
      initialType="expense"
      categories={categories}
      transactions={[lunch]}
      budgets={[{ id: "b1", category: "Food", amount: 500, month: "2026-06" }]}
      recurringEntries={[]}
      pendingPayments={[]}
      onChange={onChange}
      onClosed={vi.fn()}
    />
  );
  return onChange;
}

const nameBox = () => document.querySelector('input[aria-required="true"]');
const alertText = () => document.querySelector('[role="alert"]')?.textContent;
const submit = () =>
  act(async () => {
    document.querySelector("form")!.requestSubmit();
  });

describe("CategorySheet", () => {
  it("refuses a name another category of the same type has", async () => {
    const onChange = open();

    type(nameBox(), "travel");
    await submit();

    expect(alertText()).toContain("already exists");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("carries a rename to the entries and budgets", async () => {
    const onChange = open();

    type(nameBox(), "Meals");
    await submit();

    const [, transactions, budgets] = onChange.mock.calls[0];
    expect(transactions[0]).toMatchObject({ category: "Meals", amount: 120 });
    expect(budgets[0]).toMatchObject({ category: "Meals", amount: 500 });
  });

  it("will not remove a sub category that entries use", async () => {
    open();

    await click(buttonNamed("Remove Tea"));

    expect(document.body.textContent).toContain("is used by 1 transaction");
    expect(buttonNamed("Remove Tea")).toBeDefined();
  });

  it("adds a new category with the typed name", async () => {
    const onChange = open(null);

    type(nameBox(), "  Office   rent ");
    await submit();

    expect(onChange.mock.calls[0][0]).toHaveLength(3);
    expect(onChange.mock.calls[0][0][2]).toMatchObject({
      name: "Office rent",
      type: "expense"
    });
  });
});
