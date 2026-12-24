import type { Transaction } from "../../types";

/** What the Home list can be narrowed and ordered by. Empty text means "off". */
export interface TransactionListOptions {
  search: string;
  /** "all", "income" or "expense". */
  type: string;
  /** "all" or a category name. */
  category: string;
  /** YYYY-MM-DD, or "" for no lower limit. */
  dateFrom: string;
  /** YYYY-MM-DD, or "" for no upper limit. */
  dateTo: string;
  /** Amount limits as typed in the form, or "" for none. */
  amountMin: string;
  amountMax: string;
  sortOrder: "newest" | "oldest";
}

export interface TransactionDayGroup {
  date: string;
  items: Transaction[];
}

/**
 * The transactions that match the options, in the chosen order. The input list
 * is never changed. Moved out of App.tsx with the same rules, unchanged.
 */
export function filterAndSortTransactions(
  transactions: readonly Transaction[],
  options: TransactionListOptions
): Transaction[] {
  const { type, category, dateFrom, dateTo, sortOrder } = options;
  const query = options.search.trim().toLowerCase();
  const min = options.amountMin === "" ? null : Number(options.amountMin);
  const max = options.amountMax === "" ? null : Number(options.amountMax);

  return transactions
    .filter(item => {
      const matchesFilter = type === "all" || item.type === type;

      const matchesSearch =
        item.title.toLowerCase().includes(query) ||
        item.category.toLowerCase().includes(query) ||
        (item.subCategory ?? "").toLowerCase().includes(query);

      const matchesCategory = category === "all" || item.category === category;

      const matchesDateFrom = !dateFrom || item.date >= dateFrom;
      const matchesDateTo = !dateTo || item.date <= dateTo;

      const matchesMin = min === null || item.amount >= min;
      const matchesMax = max === null || item.amount <= max;

      return (
        matchesFilter &&
        matchesSearch &&
        matchesCategory &&
        matchesDateFrom &&
        matchesDateTo &&
        matchesMin &&
        matchesMax
      );
    })
    .sort((a, b) =>
      sortOrder === "newest"
        ? b.date.localeCompare(a.date) || b.createdAt - a.createdAt
        : a.date.localeCompare(b.date) || a.createdAt - b.createdAt
    );
}

/** Groups an already ordered list into runs of the same date. */
export function groupTransactionsByDay(
  transactions: readonly Transaction[]
): TransactionDayGroup[] {
  const groups: TransactionDayGroup[] = [];

  for (const item of transactions) {
    const last = groups[groups.length - 1];

    if (last && last.date === item.date) {
      last.items.push(item);
    } else {
      groups.push({ date: item.date, items: [item] });
    }
  }

  return groups;
}

/** How many rows Home draws before the person asks for more. */
export const TRANSACTION_PAGE_SIZE = 200;

/**
 * The first `maxRows` rows of the day groups, in the same order, cutting inside
 * a day when needed. Drawing thousands of rows slows scrolling on a mid-range
 * phone; the totals and filters still use every transaction.
 */
export function limitDayGroups(
  groups: TransactionDayGroup[],
  maxRows: number
): { groups: TransactionDayGroup[]; shown: number; total: number } {
  const total = groups.reduce((sum, group) => sum + group.items.length, 0);

  if (total <= maxRows) return { groups, shown: total, total };

  const kept: TransactionDayGroup[] = [];
  let left = Math.max(0, maxRows);

  for (const group of groups) {
    if (left <= 0) break;

    const items = group.items.slice(0, left);

    kept.push({ date: group.date, items });
    left -= items.length;
  }

  return { groups: kept, shown: Math.max(0, maxRows), total };
}

/** "Today", "Yesterday", or a short date, for the heading of a day on Home. */
export function dayLabel(date: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return date || "No date";

  const now = new Date();
  const iso = (value: Date) =>
    [
      value.getFullYear(),
      String(value.getMonth() + 1).padStart(2, "0"),
      String(value.getDate()).padStart(2, "0")
    ].join("-");

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);

  if (date === iso(now)) return "Today";
  if (date === iso(yesterday)) return "Yesterday";

  return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}
