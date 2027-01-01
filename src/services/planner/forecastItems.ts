import { daysBetween } from "../dates/dates";
import type { AppData, Transaction } from "../../types";
import { toPaise } from "../money/money";
import { pendingStatusKey, remainingAmount } from "../pending/pendingMath";
import { addDays, addMonths, dueOccurrences, isRealDate } from "./recurrence";
import { isOccurrenceHandled } from "./recurringModel";

export type ForecastInput = Pick<
  AppData,
  | "transactions"
  | "pendingPayments"
  | "recurringEntries"
  | "cashDistributions"
  | "deletedTransactionIds"
>;

/** Furthest day ahead that is ever forecast (about two years). */
export const MAX_FORECAST_DAYS = 730;

/** History needed before "usual spending" may be estimated. */
export const MIN_HISTORY_DAYS = 30;
export const MIN_HISTORY_EXPENSES = 5;
const ESTIMATE_LOOKBACK_DAYS = 90;

/* ----------------------------------------------------------------- items */

export type ForecastItemKind = "receipt" | "recurring_income" | "recurring_expense";

export interface ForecastItem {
  id: string;
  /** The day it is counted on. A recurring occurrence already due is counted today. */
  date: string;
  kind: ForecastItemKind;
  direction: "in" | "out";
  label: string;
  /** Always positive. `direction` says whether it comes in or goes out. */
  amountPaise: number;
  /** The date it was really due, when that is earlier than `date`. */
  dueDate?: string;
}

export interface ReceivableGroup {
  count: number;
  totalPaise: number;
}

interface CollectedItems {
  items: ForecastItem[];
  overdueReceivables: ReceivableGroup;
  undatedReceivables: ReceivableGroup;
}

export function collectItems(
  input: ForecastInput,
  today: string,
  last: string
): CollectedItems {
  const items: ForecastItem[] = [];
  const overdue: ReceivableGroup = { count: 0, totalPaise: 0 };
  const undated: ReceivableGroup = { count: 0, totalPaise: 0 };

  for (const payment of input.pendingPayments ?? []) {
    const status = pendingStatusKey(payment, today);

    if (status === "paid" || status === "cancelled") continue;

    const remaining = toPaise(remainingAmount(payment));

    if (remaining <= 0) continue;

    if (!isRealDate(payment.expectedDate)) {
      undated.count += 1;
      undated.totalPaise += remaining;
    } else if (payment.expectedDate < today) {
      overdue.count += 1;
      overdue.totalPaise += remaining;
    } else if (payment.expectedDate <= last) {
      items.push({
        id: `receipt_${payment.id}`,
        date: payment.expectedDate,
        kind: "receipt",
        direction: "in",
        label: payment.customerName || "Customer receipt",
        amountPaise: remaining
      });
    }
  }

  for (const entry of input.recurringEntries ?? []) {
    if (entry.status !== "active" || entry.nextDueDate === "") continue;

    const amount = toPaise(entry.amount);

    if (amount <= 0) continue;

    for (const dueDate of dueOccurrences(entry, last, MAX_FORECAST_DAYS + 1)) {
      if (
        isOccurrenceHandled(
          entry.id,
          dueDate,
          input.transactions,
          input.deletedTransactionIds
        )
      ) {
        continue;
      }

      const late = dueDate < today;

      items.push({
        id: `recurring_${entry.id}_${dueDate}`,
        date: late ? today : dueDate,
        kind: entry.type === "income" ? "recurring_income" : "recurring_expense",
        direction: entry.type === "income" ? "in" : "out",
        label: entry.name,
        amountPaise: amount,
        ...(late ? { dueDate } : {})
      });
    }
  }

  items.sort((a, b) => a.date.localeCompare(b.date) || a.label.localeCompare(b.label));

  return { items, overdueReceivables: overdue, undatedReceivables: undated };
}

/* -------------------------------------------------------------- estimate */

export interface EstimateInfo {
  available: boolean;
  /** Average spending per day that is not already a recurring entry. */
  dailyPaise: number;
  basisDays: number;
  basisCount: number;
  /** Why it is unavailable. Empty when it is available. */
  reason: string;
}

export function estimateUsualSpending(
  transactions: readonly Transaction[],
  today: string
): EstimateInfo {
  const dated = transactions.filter(item => isRealDate(item.date));
  const earliest = dated.reduce<string | null>(
    (found, item) => (found === null || item.date < found ? item.date : found),
    null
  );
  const historyDays = earliest === null ? 0 : daysBetween(earliest, today) + 1;
  const start = addDays(today, -ESTIMATE_LOOKBACK_DAYS);

  const spending = dated.filter(
    item =>
      item.type === "expense" &&
      !item.recurringId &&
      !item.walletPaymentId &&
      item.date >= start &&
      item.date <= today
  );

  const base = { dailyPaise: 0, basisDays: 0, basisCount: spending.length };

  if (historyDays < MIN_HISTORY_DAYS) {
    return {
      ...base,
      available: false,
      reason: `Needs at least ${MIN_HISTORY_DAYS} days of history. You have ${Math.max(0, historyDays)}.`
    };
  }

  if (spending.length < MIN_HISTORY_EXPENSES) {
    return {
      ...base,
      available: false,
      reason: `Needs at least ${MIN_HISTORY_EXPENSES} everyday expenses in the last ${ESTIMATE_LOOKBACK_DAYS} days. You have ${spending.length}.`
    };
  }

  const basisDays = Math.min(ESTIMATE_LOOKBACK_DAYS, historyDays);
  const total = spending.reduce((sum, item) => sum + toPaise(item.amount), 0);

  return {
    available: true,
    dailyPaise: Math.round(total / basisDays),
    basisDays,
    basisCount: spending.length,
    reason: ""
  };
}

/** Average monthly spending over the last three full months that have expenses. */
export function monthlyExpenseBaseline(
  transactions: readonly Transaction[],
  today: string
): { averagePaise: number; months: number } {
  const first = `${today.slice(0, 7)}-01`;
  const totals = new Map<string, number>();

  for (let back = 1; back <= 3; back += 1)
    totals.set(addMonths(first, -back).slice(0, 7), 0);

  for (const item of transactions) {
    // Wallet payments come back, so they are not usual spending.
    if (item.type !== "expense" || item.walletPaymentId || !isRealDate(item.date)) {
      continue;
    }

    const key = item.date.slice(0, 7);
    const current = totals.get(key);

    if (current !== undefined) totals.set(key, current + toPaise(item.amount));
  }

  const filled = [...totals.values()].filter(value => value > 0);
  const sum = filled.reduce((a, b) => a + b, 0);

  return {
    averagePaise: filled.length > 0 ? Math.round(sum / filled.length) : 0,
    months: filled.length
  };
}
