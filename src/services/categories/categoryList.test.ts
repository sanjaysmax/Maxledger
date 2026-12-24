import { describe, expect, it } from "vitest";
import type { Category, Transaction } from "../../types";
import { buildCategoryList, usageByCategory } from "./categoryList";

const cat = (
  id: string,
  name: string,
  type: Category["type"] = "expense",
  extra: Partial<Category> = {}
): Category => ({ id, name, type, color: "#000", icon: "circle", ...extra });

const tx = (category: string, type: Transaction["type"] = "expense") =>
  ({ id: Math.random().toString(36), category, type }) as Transaction;

const list: Category[] = [
  cat("inv", "Investment"),
  cat("silver", "Silver ETF", "expense", { parentId: "inv" }),
  cat("food", "Food", "expense", { subCategories: ["Snacks"] }),
  cat("salary", "Salary", "income"),
  cat("gift-in", "Gift", "income"),
  cat("gift-out", "Gift", "expense")
];

const names = (view: ReturnType<typeof buildCategoryList>) =>
  view.rows.map(row => row.category.name);

describe("usageByCategory", () => {
  it("counts per type, so a shared name stays apart", () => {
    const usage = usageByCategory([tx("Gift", "income"), tx("Gift"), tx("Gift")]);

    expect(usage.get("income:Gift")).toBe(1);
    expect(usage.get("expense:Gift")).toBe(2);
  });
});

describe("buildCategoryList", () => {
  it("shows one tab and follows each main category with its sub categories", () => {
    const view = buildCategoryList(list, [], "expense", "");

    expect(names(view)).toEqual(["Investment", "Silver ETF", "Food", "Gift"]);
    expect(buildCategoryList(list, [], "income", "").rows).toHaveLength(2);
  });

  it("adds a main category's own entries and its sub categories' entries", () => {
    const view = buildCategoryList(
      list,
      [tx("Investment"), tx("Silver ETF"), tx("Silver ETF")],
      "expense",
      ""
    );

    const main = view.rows[0];
    const sub = view.rows[1];

    expect(main).toMatchObject({ own: 1, used: 3, kidCount: 1 });
    expect(sub).toMatchObject({ own: 2, used: 2, kidCount: 0, parentName: "Investment" });
  });

  it("does not count an income entry against an expense category of the same name", () => {
    const view = buildCategoryList(list, [tx("Gift", "income")], "expense", "");

    expect(view.rows.find(row => row.category.id === "gift-out")?.used).toBe(0);
  });

  it("searches names and sub category names, and counts matches per tab", () => {
    const view = buildCategoryList(list, [], "expense", "snack");

    expect(names(view)).toEqual(["Food"]);
    expect(view.expenseMatches).toBe(1);
    expect(view.incomeMatches).toBe(0);
  });

  it("keeps a main category when only its sub category matches, and the other way round", () => {
    expect(names(buildCategoryList(list, [], "expense", "silver"))).toEqual([
      "Investment",
      "Silver ETF"
    ]);
    expect(names(buildCategoryList(list, [], "expense", "invest"))).toEqual([
      "Investment",
      "Silver ETF"
    ]);
  });

  it("returns no rows when nothing matches", () => {
    const view = buildCategoryList(list, [], "expense", "zzz");

    expect(view.rows).toEqual([]);
    expect(view.incomeMatches + view.expenseMatches).toBe(0);
  });

  it("shows a sub category on its own when its main category does not match the tab", () => {
    const orphan = [cat("a", "Alpha", "expense", { parentId: "missing" })];

    expect(names(buildCategoryList(orphan, [], "expense", ""))).toEqual(["Alpha"]);
  });
});
