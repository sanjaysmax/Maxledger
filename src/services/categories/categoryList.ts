/**
 * What the Categories list shows, worked out in one pass.
 *
 * Display only: nothing here changes a category, a transaction or any amount.
 * It replaces filtering the whole list again for every row.
 */
import type { Category, Transaction } from "../../types";
import { emojiFor } from "./emoji";

export interface CategoryRowModel {
  category: Category;
  /** Name of the main category, when this row is a sub category. */
  parentName?: string;
  /** All of its sub categories, matching the search or not. */
  kidCount: number;
  /** Transactions filed directly under this category. */
  own: number;
  /** Its own transactions plus those of its sub categories. */
  used: number;
  emoji: string;
}

export interface CategoryListView {
  rows: CategoryRowModel[];
  incomeMatches: number;
  expenseMatches: number;
}

/**
 * Transactions per category, split by type like the delete check, so an income
 * and an expense category that share a name never mix.
 */
export function usageByCategory(
  transactions: readonly Transaction[]
): Map<string, number> {
  const usage = new Map<string, number>();

  for (const t of transactions) {
    const key = `${t.type}:${t.category}`;
    usage.set(key, (usage.get(key) ?? 0) + 1);
  }

  return usage;
}

/**
 * The rows for one tab. `query` is already trimmed and lower case; empty means
 * no search. A category matches when it, its main category or one of its sub
 * categories has the text in its name or its sub category names. Each main
 * category is followed by its sub categories.
 */
export function buildCategoryList(
  categories: readonly Category[],
  transactions: readonly Transaction[],
  view: Category["type"],
  query: string
): CategoryListView {
  const byId = new Map<string, Category>();
  const kidsOf = new Map<string, Category[]>();

  for (const c of categories) {
    byId.set(c.id, c);

    if (c.parentId) {
      const list = kidsOf.get(c.parentId);

      if (list) list.push(c);
      else kidsOf.set(c.parentId, [c]);
    }
  }

  const own = (item: Category) =>
    item.name.toLowerCase().includes(query) ||
    (item.subCategories ?? []).some(s => s.toLowerCase().includes(query));

  const matches = (category: Category) => {
    if (!query) return true;

    const parent = category.parentId ? byId.get(category.parentId) : undefined;

    return (
      own(category) ||
      Boolean(parent && own(parent)) ||
      (kidsOf.get(category.id) ?? []).some(own)
    );
  };

  let incomeMatches = 0;
  let expenseMatches = 0;
  const visible: Category[] = [];

  for (const c of categories) {
    if (!matches(c)) continue;

    if (c.type === "income") incomeMatches += 1;
    else expenseMatches += 1;

    if (c.type === view) visible.push(c);
  }

  const visibleIds = new Set(visible.map(c => c.id));
  const visibleKids = new Map<string, Category[]>();

  for (const c of visible) {
    if (c.parentId && visibleIds.has(c.parentId)) {
      const list = visibleKids.get(c.parentId);

      if (list) list.push(c);
      else visibleKids.set(c.parentId, [c]);
    }
  }

  const usage = usageByCategory(transactions);
  const count = (c: Category) => usage.get(`${c.type}:${c.name}`) ?? 0;

  const rowFor = (category: Category): CategoryRowModel => {
    const kids = kidsOf.get(category.id) ?? [];
    const direct = count(category);

    return {
      category,
      parentName: category.parentId ? byId.get(category.parentId)?.name : undefined,
      kidCount: kids.length,
      own: direct,
      used: kids.reduce((sum, kid) => sum + count(kid), direct),
      emoji: emojiFor(category.name, categories as Category[], category.type)
    };
  };

  const rows: CategoryRowModel[] = [];

  for (const root of visible) {
    if (root.parentId && visibleIds.has(root.parentId)) continue;

    rows.push(rowFor(root));

    for (const kid of visibleKids.get(root.id) ?? []) rows.push(rowFor(kid));
  }

  return { rows, incomeMatches, expenseMatches };
}
