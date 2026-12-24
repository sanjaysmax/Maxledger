import { describe, expect, it } from "vitest";
import type { Category } from "../../types";
import { budgetPercent, budgetSpent, budgetStatus, sortBudgets } from "./budgetView";

const cat = (id: string, name: string, parentId?: string): Category =>
  ({ id, name, type: "expense", parentId }) as Category;

describe("budgetStatus", () => {
  it("is ok below 80%", () => {
    expect(budgetStatus(1000, 0)).toBe("ok");
    expect(budgetStatus(1000, 799)).toBe("ok");
  });

  it("is near from 80% up to and including the budget", () => {
    expect(budgetStatus(1000, 800)).toBe("near");
    expect(budgetStatus(1000, 1000)).toBe("near");
  });

  it("is over only when spending is above the budget", () => {
    expect(budgetStatus(1000, 1000.01)).toBe("over");
  });

  it("does not divide by a zero budget", () => {
    expect(budgetStatus(0, 0)).toBe("ok");
    expect(budgetStatus(0, 5)).toBe("over");
  });
});

describe("budgetPercent", () => {
  it("gives the used share", () => {
    expect(budgetPercent(200, 50)).toBe(25);
    expect(budgetPercent(200, 300)).toBe(150);
  });

  it("reads a zero or missing budget as 0%, never NaN or Infinity", () => {
    expect(budgetPercent(0, 0)).toBe(0);
    expect(budgetPercent(0, 40)).toBe(0);
  });
});

describe("budgetSpent", () => {
  const categories = [cat("f", "Food"), cat("g", "Groceries", "f"), cat("t", "Travel")];
  const spending = { Food: 100, Groceries: 250, Travel: 70 };

  it("Overall is the total of all spending", () => {
    expect(budgetSpent(categories, spending, 420, "Overall")).toBe(420);
  });

  it("a main category includes its sub categories", () => {
    expect(budgetSpent(categories, spending, 420, "Food")).toBe(350);
  });

  it("a sub category counts only itself", () => {
    expect(budgetSpent(categories, spending, 420, "Groceries")).toBe(250);
  });

  it("a category with no spending is 0", () => {
    expect(budgetSpent(categories, {}, 0, "Travel")).toBe(0);
  });
});

describe("sortBudgets", () => {
  const spentBy: Record<string, number> = { a: 50, b: 900, c: 1500, d: 850, e: 10 };
  const items = [
    { id: "a", amount: 1000 },
    { id: "b", amount: 1000 },
    { id: "c", amount: 1000 },
    { id: "d", amount: 1000 },
    { id: "e", amount: 0 }
  ];

  it("lists over first, then near, then ok, by how much is used", () => {
    const sorted = sortBudgets(items, item => spentBy[item.id]);

    // e has a zero budget and spending: over, with 0% used. c is over at 150%.
    expect(sorted.map(item => item.id)).toEqual(["c", "e", "b", "d", "a"]);
  });

  it("does not change the list it was given", () => {
    const copy = [...items];
    sortBudgets(items, item => spentBy[item.id]);
    expect(items).toEqual(copy);
  });
});
