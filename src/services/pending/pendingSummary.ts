/**
 * Pending-payment figures for the Analytics report PDFs. Only money that is
 * still to be collected counts: paid and cancelled payments are left out.
 */
import type { PendingPayment } from "../../types";
import { formatDate, moneyFixed, today as currentDate } from "../money/format";
import { sumMoney } from "../money/money";
import { pendingStatusKey, remainingAmount, type PendingStatusKey } from "./pendingMath";

/** Inclusive YYYY-MM-DD bounds, compared as text. */
export interface SummaryRange {
  from: string;
  to: string;
}

/**
 * The date that places a payment in a report period: the day the event or work
 * happened, else the day the money was expected. "" when it has neither.
 */
export const pendingPeriodDate = (payment: PendingPayment): string =>
  payment.eventAttendedDate || payment.expectedDate || "";

export interface PendingSummary {
  /** Payments still open, soonest due first; no due date goes last. */
  open: PendingPayment[];
  outstanding: number;
  overdueCount: number;
  overdueAmount: number;
  /** Open payments left out because they fall outside the range. */
  outsideCount: number;
  outsideAmount: number;
  statusOf: (payment: PendingPayment) => PendingStatusKey;
}

/**
 * With a range, only payments whose event date falls inside it are counted, so
 * a November report does not show October work. Without one, every open
 * payment counts.
 */
export function summarizePending(
  payments: PendingPayment[],
  today = currentDate(),
  range?: SummaryRange
): PendingSummary {
  const statusOf = (payment: PendingPayment) => pendingStatusKey(payment, today);
  const isOpen = (payment: PendingPayment) =>
    !["paid", "cancelled"].includes(statusOf(payment));
  const inRange = (payment: PendingPayment) => {
    if (!range) return true;
    const date = pendingPeriodDate(payment);
    return date !== "" && date >= range.from && date <= range.to;
  };

  const outside = payments.filter(item => isOpen(item) && !inRange(item));

  const open = payments
    .filter(item => isOpen(item) && inRange(item))
    .sort((a, b) =>
      (a.expectedDate || "9999-12-31").localeCompare(b.expectedDate || "9999-12-31")
    );

  const overdue = open.filter(item => statusOf(item) === "overdue");

  return {
    open,
    outstanding: sumMoney(open.map(remainingAmount)),
    overdueCount: overdue.length,
    overdueAmount: sumMoney(overdue.map(remainingAmount)),
    outsideCount: outside.length,
    outsideAmount: sumMoney(outside.map(remainingAmount)),
    statusOf
  };
}

/** Customer name over the income category, or just the category when there is no name. */
export function pendingLabel(item: PendingPayment): string {
  const category = item.category || "Pending payment";
  const name = item.customerName?.trim();
  return name && name !== category ? `${name}\n${category}` : category;
}

/** Words for the pending section, shared with the text PDF. */
export function pendingIntro(pending: PendingSummary, periodOnly: boolean): string {
  const overdue =
    pending.overdueCount > 0
      ? `, ${pending.overdueCount} overdue (${moneyFixed(pending.overdueAmount)})`
      : "";

  return (
    `${periodOnly ? "Work done in this period" : `Status as of ${formatDate(currentDate())}`}. ` +
    `${pending.open.length} ${pending.open.length === 1 ? "payment" : "payments"} open, ` +
    `${moneyFixed(pending.outstanding)} to collect${overdue}.`
  );
}

export const pendingEmptyText = (pending: PendingSummary, periodOnly: boolean): string =>
  periodOnly && pending.outsideCount > 0
    ? "Nothing from this period is waiting to be collected."
    : "Nothing is waiting to be collected.";

export const pendingOutsideNote = (pending: PendingSummary): string =>
  `${pending.outsideCount} older or later ${pending.outsideCount === 1 ? "payment" : "payments"} ` +
  `(${moneyFixed(pending.outsideAmount)}) from other periods ${pending.outsideCount === 1 ? "is" : "are"} not included.`;
