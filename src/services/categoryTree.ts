/**
 * Main categories and sub categories.
 *
 * A sub category is an ordinary category that has a `parentId`. Entries are
 * still saved with the plain category name, so nothing stored has to be
 * rewritten and old backups keep working.
 *
 * Rules:
 * - Only one level: a sub category cannot have sub categories of its own.
 * - A sub category has the same type (income or expense) as its main category.
 * - A main category that has sub categories is a heading only. Entries use its
 *   sub categories. Its total is its own old entries plus its sub categories.
 * - A main category with no sub categories is used directly, like before.
 */
import type { Category, TransactionType } from "../types";
import { addMoney } from "./money";

type Item = Pick<Category, "id" | "name" | "type" | "parentId">;

const SEPARATOR = " › ";

export function childrenOf<T extends Item>(
  categories: readonly T[],
  parentId: string
): T[] {
  return categories.filter(item => item.parentId === parentId);
}

export function hasChildren(categories: readonly Item[], id: string): boolean {
  return categories.some(item => item.parentId === id);
}

export function parentOf<T extends Item>(
  categories: readonly T[],
  category: Item
): T | undefined {
  return category.parentId
    ? categories.find(item => item.id === category.parentId)
    : undefined;
}

/** "Investment › Silver ETF" for a sub category, the plain name for any other. */
export function categoryPath(categories: readonly Item[], category: Item): string {
  const parent = parentOf(categories, category);
  return parent ? `${parent.name}${SEPARATOR}${category.name}` : category.name;
}

/** True for a main category that has sub categories: it cannot take entries. */
export function isHeadingOnly(categories: readonly Item[], category: Item): boolean {
  return hasChildren(categories, category.id);
}

/** The categories an entry may be filed under: everything except heading-only mains. */
export function entryCategories<T extends Item>(
  categories: readonly T[],
  type: TransactionType
): T[] {
  return categories.filter(
    item => item.type === type && !hasChildren(categories, item.id)
  );
}

/** The name used for an entry's category in reports: the main category's name. */
export function mainNameOf(
  categories: readonly Item[],
  name: string,
  type: TransactionType
): string {
  const found = categories.find(item => item.name === name && item.type === type);
  const parent = found ? parentOf(categories, found) : undefined;
  return parent ? parent.name : name;
}

/**
 * Spending (or income) of a category from a name-to-amount map. For a main
 * category this is its own amount plus every sub category.
 */
export function rolledUpAmount(
  categories: readonly Item[],
  byName: Readonly<Record<string, number>>,
  name: string,
  type: TransactionType
): number {
  const found = categories.find(item => item.name === name && item.type === type);
  let total = byName[name] || 0;

  if (found) {
    for (const child of childrenOf(categories, found.id)) {
      total = addMoney(total, byName[child.name] || 0);
    }
  }

  return total;
}

/**
 * Why `parentId` cannot be the main category of `id`, or "" when it is allowed.
 * `id` is null for a category that is not saved yet.
 */
export function parentProblem(
  categories: readonly Item[],
  id: string | null,
  type: TransactionType,
  parentId: string
): string {
  if (!parentId) return "";

  const parent = categories.find(item => item.id === parentId);

  if (!parent) return "That main category no longer exists.";
  if (id && parent.id === id) return "A category cannot be its own main category.";
  if (parent.parentId)
    return `"${parent.name}" is already a sub category. Choose a main category.`;
  if (parent.type !== type) return `The main category must be an ${type} category too.`;
  if (id && hasChildren(categories, id)) {
    return "This category has sub categories, so it cannot become a sub category itself.";
  }

  return "";
}

/**
 * Drops any `parentId` that breaks the rules (missing parent, itself, parent
 * is a sub category, different type). Used on restore and sync so a bad value
 * can never hide a category. Returns the same array when nothing changes.
 */
export function cleanParents<T extends Item>(categories: T[]): T[] {
  const byId = new Map(categories.map(item => [item.id, item]));
  let changed = false;

  const result = categories.map(item => {
    if (!item.parentId) return item;

    const parent = byId.get(item.parentId);
    const bad =
      !parent ||
      parent.id === item.id ||
      Boolean(parent.parentId) ||
      parent.type !== item.type;

    if (!bad) return item;

    changed = true;
    const { parentId: _removed, ...rest } = item;
    void _removed;
    return rest as T;
  });

  return changed ? result : categories;
}
