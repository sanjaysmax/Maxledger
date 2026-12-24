/**
 * Whether a category can be deleted. Nothing is changed here: the screen shows
 * the message and stops, or goes on to ask "are you sure?".
 *
 * Transactions, budgets, recurring entries and income pending payments all
 * store the category by name. Deleting a category that one of them still uses
 * would leave it pointing at a category that is gone, so each is checked.
 */
import type {
  Budget,
  Category,
  PendingPayment,
  RecurringEntry,
  Transaction
} from "../../types";

interface Used {
  transactions: readonly Transaction[];
  budgets: readonly Budget[];
  recurringEntries: readonly RecurringEntry[];
  pendingPayments: readonly PendingPayment[];
}

/** The reason the category cannot be deleted yet, or null when it can. */
export function deleteBlocker(category: Category, used: Used): string | null {
  const { name, type } = category;

  const transactionCount = used.transactions.filter(
    t => t.category === name && t.type === type
  ).length;

  if (transactionCount > 0) {
    return `"${name}" is used by ${transactionCount} transaction${transactionCount === 1 ? "" : "s"}. Change those transactions to another category first.`;
  }

  const budgetCount =
    type === "expense" ? used.budgets.filter(b => b.category === name).length : 0;

  if (budgetCount > 0) {
    return `"${name}" has ${budgetCount} budget${budgetCount === 1 ? "" : "s"}. Remove ${budgetCount === 1 ? "it" : "them"} in Budgets first.`;
  }

  const recurringCount = used.recurringEntries.filter(
    entry => entry.category === name && entry.type === type
  ).length;

  if (recurringCount > 0) {
    return `"${name}" is used by ${recurringCount} recurring entr${recurringCount === 1 ? "y" : "ies"}. Change ${recurringCount === 1 ? "it" : "them"} in Recurring first.`;
  }

  const pendingCount =
    type === "income" ? used.pendingPayments.filter(p => p.category === name).length : 0;

  if (pendingCount > 0) {
    return `"${name}" is used by ${pendingCount} pending payment${pendingCount === 1 ? "" : "s"}. Change ${pendingCount === 1 ? "its" : "their"} category in Pending first.`;
  }

  return null;
}
