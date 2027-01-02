/**
 * What the Budgets tab shows for each budget. Pure helpers: they only read the
 * numbers they are given and never save anything. The rules are the same ones
 * the tab always used: a main category counts its sub categories, "Overall"
 * counts all spending, over means more than the budget, near means 80% or more.
 */
import type { Category, Transaction } from "../../types";
import { addMoney, sumMoney } from "../money/money";
import { withoutWalletMoney } from "../money/totals";
import { rolledUpAmount } from "./categoryTree";

export type BudgetStatus = "ok" | "near" | "over";

/** Amount spent against a budget name: "Overall" is all spending. */
export function budgetSpent(
  categories: readonly Category[],
  spending: Readonly<Record<string, number>>,
  totalSpent: number,
  name: string
): number {
  return name === "Overall"
    ? totalSpent
    : rolledUpAmount(categories, spending, name, "expense");
}

/**
 * What a budget has used in its month ("YYYY-MM"). Exports, the calendar,
 * reminders and insights use this so they always match the Budgets tab.
 */
export function budgetSpentInMonth(
  categories: readonly Category[],
  transactions: readonly Transaction[],
  month: string,
  name: string
): number {
  const spending: Record<string, number> = {};

  for (const item of withoutWalletMoney(transactions)) {
    if (item.type !== "expense" || item.date.slice(0, 7) !== month) continue;

    spending[item.category] = addMoney(spending[item.category] || 0, item.amount);
  }

  return budgetSpent(categories, spending, sumMoney(Object.values(spending)), name);
}

export function budgetStatus(amount: number, spent: number): BudgetStatus {
  if (spent > amount) return "over";
  if (amount > 0 && (spent / amount) * 100 >= 80) return "near";
  return "ok";
}

/** Share of the budget used. A budget of zero (never saved by the form) reads as 0%. */
export function budgetPercent(amount: number, spent: number): number {
  return amount > 0 ? (spent / amount) * 100 : 0;
}

const SEVERITY: Record<BudgetStatus, number> = { over: 0, near: 1, ok: 2 };

/**
 * Over-budget first, then near the limit, then the rest by how much is used.
 * Returns a new list.
 */
export function sortBudgets<T extends { amount: number }>(
  items: readonly T[],
  spentOf: (item: T) => number
): T[] {
  const rows = items.map(item => {
    const spent = spentOf(item);

    return {
      item,
      severity: SEVERITY[budgetStatus(item.amount, spent)],
      percent: budgetPercent(item.amount, spent)
    };
  });

  return rows
    .sort((a, b) => a.severity - b.severity || b.percent - a.percent)
    .map(row => row.item);
}
