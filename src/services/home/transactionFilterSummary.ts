import type { Filter } from "../../appConfig";
import { addMoney } from "../money/money";
import type { Transaction } from "../../types";

/** What the Home search and filter controls are set to. */
export type FilterControls = {
  search: string;
  type: Filter;
  category: string;
  dateFrom: string;
  dateTo: string;
  amountMin: string;
  amountMax: string;
  sortOrder: "newest" | "oldest";
};

/**
 * How many advanced filters are on, for the badge on the Filters button. A date
 * range and an amount range count once each, even when only one end is set.
 * The search box and the income/expense chips have their own place on screen
 * and are not counted.
 */
export function countActiveFilters(controls: FilterControls): number {
  return (
    (controls.category !== "all" ? 1 : 0) +
    (controls.dateFrom !== "" || controls.dateTo !== "" ? 1 : 0) +
    (controls.amountMin !== "" || controls.amountMax !== "" ? 1 : 0) +
    (controls.sortOrder !== "newest" ? 1 : 0)
  );
}

/** True when anything narrows the list, so "Clear filters" is worth showing. */
export function hasActiveFilters(controls: FilterControls): boolean {
  return (
    controls.search.trim() !== "" ||
    controls.type !== "all" ||
    controls.category !== "all" ||
    controls.dateFrom !== "" ||
    controls.dateTo !== "" ||
    controls.amountMin !== "" ||
    controls.amountMax !== ""
  );
}

/** Income and expense totals of the list on screen, added exactly. */
export function totalsByType(transactions: Transaction[]): {
  income: number;
  expenses: number;
} {
  let income = 0;
  let expenses = 0;

  for (const item of transactions) {
    if (item.type === "income") income = addMoney(income, item.amount);
    else if (item.type === "expense") expenses = addMoney(expenses, item.amount);
  }

  return { income, expenses };
}
