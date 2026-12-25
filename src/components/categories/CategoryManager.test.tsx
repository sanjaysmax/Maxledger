// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CategoryManager from "./CategoryManager";
import { buttonNamed, click, render, unmountAll } from "../../testing/render";
import type { Category, Transaction } from "../../types";

const confirmAction = vi.hoisted(() => vi.fn());
const showToast = vi.hoisted(() => vi.fn());
vi.mock("../../services/ui/confirm", () => ({ confirmAction }));
vi.mock("../../services/ui/toast", () => ({ showToast }));

const categories = [
  { id: "food", name: "Food", type: "expense" },
  { id: "tea", name: "Tea", type: "expense", parentId: "food" }
] as Category[];

beforeEach(() => vi.resetAllMocks());
afterEach(unmountAll);

function open(transactions: Transaction[] = []) {
  const onChange = vi.fn();
  const host = render(
    <CategoryManager
      categories={categories}
      transactions={transactions}
      budgets={[]}
      recurringEntries={[]}
      pendingPayments={[]}
      onChange={onChange}
    />
  );
  const remove = () =>
    click(host.querySelector('button[aria-label^="Delete"][aria-label*="Food"]'));
  return { host, onChange, remove };
}

describe("CategoryManager delete", () => {
  it("keeps the sub category as a main category", async () => {
    confirmAction.mockResolvedValue(true);
    const { onChange, remove } = open();
    await remove();
    const [next] = onChange.mock.calls[0];
    expect(next).toHaveLength(1);
    expect(next[0]).toMatchObject({ id: "tea", parentId: undefined });
    expect(next[0].updatedAt).toEqual(expect.any(Number));
  });

  it("changes nothing when the user cancels", async () => {
    confirmAction.mockResolvedValue(false);
    const { onChange, remove } = open();
    await remove();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("refuses to delete a category that has entries", async () => {
    const { onChange, remove } = open([
      { id: "t1", type: "expense", category: "Food", amount: 10 } as Transaction
    ]);
    await remove();
    expect(showToast).toHaveBeenCalledOnce();
    expect(confirmAction).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("switches between expense and income", async () => {
    const { host } = open();
    await click(
      [...host.querySelectorAll("button")].find(b => b.textContent?.includes("Income"))
    );
    expect(host.textContent).toContain("No income categories yet");
    expect(buttonNamed("Add income category")).toBeDefined();
  });
});
