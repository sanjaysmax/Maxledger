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

/* ------------------------------------------------------------------ */
/* Exports (PDF, Excel, CSV)                                           */
/* ------------------------------------------------------------------ */

/** What a report row shows when a main category has entries outside its sub categories. */
export const NO_SUB_LABEL = "No sub category";

interface EntryLike {
  category: string;
  type: TransactionType;
  /** Old text sub category kept on entries made before real sub categories. */
  subCategory?: string;
}

/**
 * Where an entry sits in a report: its main category and its sub category.
 * An entry filed under a sub category is saved with the sub category's name,
 * so its main comes from the category list. An entry under a plain category
 * keeps any old text sub category. `sub` is "" when there is none.
 */
export function categoryPlace(
  categories: readonly Item[],
  entry: EntryLike
): { main: string; sub: string } {
  const found = categories.find(
    item => item.name === entry.category && item.type === entry.type
  );
  const parent = found ? parentOf(categories, found) : undefined;

  return parent
    ? { main: parent.name, sub: entry.category }
    : { main: entry.category, sub: entry.subCategory?.trim() || "" };
}

export interface ExportCategoryOption {
  /** What is stored in the selection: "Food" or "Food › Snacks". */
  key: string;
  main: string;
  /** "" for a main category. */
  sub: string;
}

/**
 * The category choices for an export, for the entries in the chosen period:
 * each main category, followed by its sub categories that have entries.
 */
export function exportCategoryOptions(
  categories: readonly Item[],
  entries: readonly EntryLike[]
): ExportCategoryOption[] {
  const subs = new Map<string, Set<string>>();

  for (const entry of entries) {
    if (!entry.category) continue;

    const { main, sub } = categoryPlace(categories, entry);
    const set = subs.get(main) ?? new Set<string>();

    if (sub) set.add(sub);
    subs.set(main, set);
  }

  return [...subs.keys()]
    .sort((a, b) => a.localeCompare(b))
    .flatMap(main => [
      { key: main, main, sub: "" },
      ...[...(subs.get(main) ?? [])]
        .sort((a, b) => a.localeCompare(b))
        .map(sub => ({ key: `${main}${SEPARATOR}${sub}`, main, sub }))
    ]);
}

/**
 * Whether an entry is inside the chosen export categories. A main category
 * takes in all its sub categories; "Main › Sub" takes in only that sub
 * category. An empty choice means everything.
 */
export function matchesExportSelection(
  categories: readonly Item[],
  entry: EntryLike,
  selected: readonly string[]
): boolean {
  if (selected.length === 0) return true;

  const { main, sub } = categoryPlace(categories, entry);

  return selected.includes(main) || (sub !== "" && selected.includes(`${main}${SEPARATOR}${sub}`));
}

export interface MainGroup {
  main: string;
  type: TransactionType;
  total: number;
  count: number;
  /** Largest first. Only present when the main has at least one sub category entry. */
  subs: { name: string; total: number; count: number }[];
}

/**
 * Adds entries up by main category, with the sub categories inside. A main
 * that has sub category entries also shows its other entries as
 * NO_SUB_LABEL, so its sub rows always add up to the main's total.
 * `measure` gives the amount to add for an entry.
 */
export function rollUpByMain<T extends EntryLike>(
  categories: readonly Item[],
  entries: readonly T[],
  measure: (entry: T) => number
): MainGroup[] {
  const groups = new Map<
    string,
    { main: string; type: TransactionType; total: number; count: number; subs: Map<string, { total: number; count: number }> }
  >();

  for (const entry of entries) {
    const { main, sub } = categoryPlace(categories, entry);
    const key = `${entry.type}|${main}`;
    const group =
      groups.get(key) ?? { main, type: entry.type, total: 0, count: 0, subs: new Map() };
    const amount = measure(entry);
    const part = group.subs.get(sub) ?? { total: 0, count: 0 };

    group.total = addMoney(group.total, amount);
    group.count += 1;
    part.total = addMoney(part.total, amount);
    part.count += 1;
    group.subs.set(sub, part);
    groups.set(key, group);
  }

  return [...groups.values()].map(group => {
    const hasSubs = [...group.subs.keys()].some(name => name !== "");

    return {
      main: group.main,
      type: group.type,
      total: group.total,
      count: group.count,
      subs: hasSubs
        ? [...group.subs.entries()]
            .map(([name, part]) => ({ name: name || NO_SUB_LABEL, ...part }))
            .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
        : []
    };
  });
}
