import { describe, expect, it } from "vitest";
import type { Category } from "../../types";
import {
  categoryPath,
  cleanParents,
  entryCategories,
  parentProblem,
  rolledUpAmount
} from "./categoryTree";
import { validateAppData } from "../data/restore";

const cat = (id: string, name: string, extra: Partial<Category> = {}): Category => ({
  id,
  name,
  type: "expense",
  color: "#000",
  icon: "circle",
  ...extra
});

const list: Category[] = [
  cat("inv", "Investment"),
  cat("pp", "Parag Parikh Flexicap", { parentId: "inv" }),
  cat("silver", "Silver ETF", { parentId: "inv" }),
  cat("food", "Food"),
  cat("salary", "Salary", { type: "income" })
];

describe("main categories with sub categories", () => {
  it("adds the sub categories up into the main category", () => {
    const spent = { "Parag Parikh Flexicap": 3000, "Silver ETF": 1000 };

    expect(rolledUpAmount(list, spent, "Investment", "expense")).toBe(4000);
  });

  it("includes older entries filed directly under the main category", () => {
    const spent = { Investment: 500, "Silver ETF": 1000.1 };

    expect(rolledUpAmount(list, spent, "Investment", "expense")).toBe(1500.1);
  });

  it("does not take entries on a main category that has sub categories", () => {
    const names = entryCategories(list, "expense").map(item => item.name);

    expect(names).toEqual(["Parag Parikh Flexicap", "Silver ETF", "Food"]);
    expect(names).not.toContain("Investment");
  });

  it("takes entries on a main category that has no sub categories", () => {
    expect(entryCategories(list, "expense").map(item => item.name)).toContain("Food");
    expect(entryCategories(list, "income").map(item => item.name)).toEqual(["Salary"]);
  });

  it("shows a sub category as Main › Sub", () => {
    expect(categoryPath(list, list[1])).toBe("Investment › Parag Parikh Flexicap");
    expect(categoryPath(list, list[3])).toBe("Food");
  });
});

describe("which main category is allowed", () => {
  it("allows a normal main category of the same type", () => {
    expect(parentProblem(list, "food", "expense", "inv")).toBe("");
    expect(parentProblem(list, null, "expense", "")).toBe("");
  });

  it("refuses itself, a sub category, another type, and a missing category", () => {
    expect(parentProblem(list, "food", "expense", "food")).not.toBe("");
    expect(parentProblem(list, "food", "expense", "silver")).not.toBe("");
    expect(parentProblem(list, "food", "expense", "salary")).not.toBe("");
    expect(parentProblem(list, "food", "expense", "gone")).not.toBe("");
  });

  it("refuses to turn a main category that has sub categories into a sub category", () => {
    expect(parentProblem(list, "inv", "expense", "food")).not.toBe("");
  });
});

describe("cleaning bad parent links", () => {
  it("keeps good links and returns the same array", () => {
    expect(cleanParents(list)).toBe(list);
  });

  it("removes links to a missing parent, a sub category, itself, or another type", () => {
    const bad = [
      cat("a", "A"),
      cat("b", "B", { parentId: "a" }),
      cat("c", "C", { parentId: "b" }),
      cat("d", "D", { parentId: "missing" }),
      cat("e", "E", { parentId: "e" }),
      cat("f", "F", { type: "income", parentId: "a" })
    ];

    const result = cleanParents(bad);

    expect(result.map(item => item.parentId)).toEqual([
      undefined, // A is a main category
      "a", // B is a valid sub category of A
      undefined, // C: its parent B is already a sub category
      undefined, // D: parent is missing
      undefined, // E: itself
      undefined // F: different type
    ]);
  });
});

describe("backup and restore", () => {
  const restore = (categories: object[]) =>
    validateAppData({ transactions: [], pendingPayments: [], categories, accounts: [] });

  it("keeps the main category link", () => {
    const result = restore([
      { id: "inv", name: "Investment", type: "expense" },
      { id: "silver", name: "Silver ETF", type: "expense", parentId: "inv" }
    ]);

    expect(result.data.categories.find(item => item.id === "silver")?.parentId).toBe(
      "inv"
    );
  });

  it("restores an old backup without any link, and drops a broken one", () => {
    const result = restore([
      { id: "a", name: "A", type: "expense" },
      { id: "b", name: "B", type: "expense", parentId: "nope" }
    ]);

    expect(result.data.categories.map(item => item.parentId)).toEqual([
      undefined,
      undefined
    ]);
  });
});
