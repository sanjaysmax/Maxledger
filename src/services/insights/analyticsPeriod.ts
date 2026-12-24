import type { Transaction } from "../../types";
import { localToday } from "../pending/pendingMath";

export type ReportMode = "monthly" | "yearly" | "custom";

/** The chosen report period. The Analytics tab keeps it, so it survives a switch to Insights or Planner. */
export interface AnalyticsPeriod {
  mode: ReportMode;
  /** "YYYY-MM" */
  month: string;
  /** "YYYY" */
  year: string;
  /** Custom range start, "YYYY-MM-DD" */
  from: string;
  /** Custom range end, "YYYY-MM-DD" */
  to: string;
}

/** "YYYY-MM" for a date. */
export const monthKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

/** This month, this year, and the year so far as the custom range. */
export function defaultAnalyticsPeriod(): AnalyticsPeriod {
  const now = new Date();

  return {
    mode: "monthly",
    month: monthKey(now),
    year: String(now.getFullYear()),
    from: `${now.getFullYear()}-01-01`,
    to: localToday()
  };
}

/**
 * The month `delta` months from `month` ("YYYY-MM"), or null when `month` is
 * empty or malformed (a cleared month input).
 */
export function shiftMonthKey(month: string, delta: number): string | null {
  const [year, mon] = month.split("-").map(Number);

  if (!year || !mon) return null;

  return monthKey(new Date(year, mon - 1 + delta, 1));
}

/**
 * Years offered in the yearly picker, newest first: the current year plus every
 * year that has a transaction.
 */
export function yearOptions(
  transactions: readonly Pick<Transaction, "date">[],
  currentYear: number
): number[] {
  const available = transactions
    .map(item => Number(item.date.slice(0, 4)))
    .filter(year => Number.isFinite(year) && year > 0);

  return [...new Set([currentYear, ...available])].sort((a, b) => b - a);
}

/**
 * Milliseconds from `now` to one second past the next local midnight. The
 * extra second keeps a timer that fires a little early from landing on the
 * same day again.
 */
export const msUntilNextDay = (now: Date): number =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1).getTime() -
  now.getTime();

/** Local midnight of a "YYYY-MM-DD" date. */
export const dateFromKey = (key: string): Date => {
  const [year, month, day] = key.split("-").map(Number);

  return new Date(year, month - 1, day);
};

/** The chosen period in words, for headings and export names. */
export function describePeriod({ mode, month, year, from, to }: AnalyticsPeriod): string {
  if (mode === "monthly") {
    const [y, m] = month.split("-").map(Number);

    return new Date(y, m - 1, 1).toLocaleDateString("en-IN", {
      month: "long",
      year: "numeric"
    });
  }

  if (mode === "yearly") return year;

  return from && to ? `${from} to ${to}` : "Select date range";
}
