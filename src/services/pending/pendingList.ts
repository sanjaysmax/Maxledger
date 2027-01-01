import type { PendingPayment } from "../../types";
import { rangeForPreset, toIsoDate, type RangePreset } from "../dates/dateRanges";
import { pendingStatusKey } from "./pendingMath";
import { today as currentDate } from "../money/format";

export const PENDING_FILTER_ORDER = [
  "current",
  "all",
  "pending",
  "partially_paid",
  "overdue",
  "paid",
  "cancelled"
] as const;

export type PendingFilterId = (typeof PENDING_FILTER_ORDER)[number];

export const PENDING_FILTER_LABELS: Record<PendingFilterId, string> = {
  current: "Active",
  all: "All",
  pending: "Pending",
  partially_paid: "Partially paid",
  overdue: "Overdue",
  paid: "Paid",
  cancelled: "Cancelled"
};

export interface PendingChip {
  id: PendingFilterId;
  label: string;
  count: number;
}

/**
 * A payment belongs to the month of its expected receiving date. If that is
 * not set it falls back to the event date, then to the day it was added.
 */
export const referenceDate = (payment: PendingPayment): string =>
  payment.expectedDate ||
  payment.eventAttendedDate ||
  toIsoDate(new Date(payment.createdAt));

/**
 * Whether the payment matches the typed text. `query` is already trimmed and
 * lower case. Text fields match as typed. The expected amount also matches when
 * the person types it with commas or a rupee sign, such as "50,000" or "₹1,50,000".
 */
export function matchesSearch(payment: PendingPayment, query: string): boolean {
  if (!query) return true;

  if (
    payment.customerName.toLowerCase().includes(query) ||
    (payment.clientName || "").toLowerCase().includes(query) ||
    (payment.location || "").toLowerCase().includes(query) ||
    (payment.notes || "").toLowerCase().includes(query) ||
    String(payment.expectedAmount).includes(query)
  ) {
    return true;
  }

  const digits = query.replace(/[₹,\s]/g, "");

  return /^\d+(\.\d+)?$/.test(digits) && String(payment.expectedAmount).includes(digits);
}

/** "current" means still owed: pending, partly paid or overdue. */
export function matchesStatus(
  payment: PendingPayment,
  id: PendingFilterId,
  today: string = currentDate()
): boolean {
  if (id === "all") return true;

  const status = pendingStatusKey(payment, today);

  if (id === "current") return status !== "paid" && status !== "cancelled";

  return status === id;
}

interface ListOptions {
  payments: PendingPayment[];
  datePreset: RangePreset;
  /** Trimmed and lower case. */
  query: string;
  filter: PendingFilterId;
  today: string;
  now?: Date;
}

/**
 * The chips (with counts) and the list on screen. Counts follow the date range
 * and the search, so each chip shows what it would give you. The list is sorted
 * by soonest expected date, and payments with no date go last.
 */
export function buildPendingList({
  payments,
  datePreset,
  query,
  filter,
  today,
  now = new Date()
}: ListOptions): { statusChips: PendingChip[]; filteredPayments: PendingPayment[] } {
  const range = rangeForPreset(datePreset, now);

  const inDateRange = (payment: PendingPayment) => {
    if (datePreset === "all") return true;

    const date = referenceDate(payment);

    return date >= range.from && date <= range.to;
  };

  const baseList = payments.filter(
    payment => inDateRange(payment) && matchesSearch(payment, query)
  );

  const statusChips = PENDING_FILTER_ORDER.map(id => ({
    id,
    label: PENDING_FILTER_LABELS[id],
    count:
      id === "all"
        ? baseList.length
        : baseList.filter(payment => matchesStatus(payment, id, today)).length
  }));

  const filteredPayments = baseList
    .filter(payment => matchesStatus(payment, filter, today))
    .sort((x, y) => {
      if (x.expectedDate !== y.expectedDate) {
        if (!x.expectedDate) return 1;
        if (!y.expectedDate) return -1;

        return x.expectedDate.localeCompare(y.expectedDate);
      }

      return x.createdAt - y.createdAt;
    });

  return { statusChips, filteredPayments };
}
