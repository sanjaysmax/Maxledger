import type { PendingPayment } from "../types";
import { formatDate } from "./format";
import { localToday, type PendingStatusKey } from "./pendingMath";

/** The income category a pending payment is filed under when none is chosen. */
export const DEFAULT_INCOME_CATEGORY = "Pending payment";

/** Rupee text for this tab, e.g. ₹1,25,000. Display only. */
export const rupees = (amount: number): string =>
  `₹${amount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export const plural = (count: number, word: string): string =>
  `${count} ${word}${count === 1 ? "" : "s"}`;

const dayNumber = (iso: string): number => {
  const [year, month, day] = iso.split("-").map(Number);
  return Math.round(Date.UTC(year, month - 1, day) / 86400000);
};

/** Whole days from `todayIso` to the date. Negative means the date has passed. */
export const daysUntil = (iso: string, todayIso: string = localToday()): number =>
  dayNumber(iso) - dayNumber(todayIso);

/** How much of the expected amount has arrived, 0 to 100. Display only. */
export function progressPercent(expected: number, received: number): number {
  return expected > 0 ? Math.min(100, Math.round((received / expected) * 100)) : 0;
}

export type DueTone = "late" | "soon" | "calm";

/** The due line on a card: what it says and how urgent it looks. */
export function dueInfo(
  payment: PendingPayment,
  status: PendingStatusKey,
  todayIso: string = localToday()
): { text: string; tone: DueTone } | null {
  const date = payment.expectedDate;

  if (status === "paid" || status === "cancelled") {
    return date ? { text: `Expected ${formatDate(date)}`, tone: "calm" } : null;
  }

  if (!date) return { text: "No due date set", tone: "calm" };

  const days = daysUntil(date, todayIso);

  if (Number.isNaN(days)) return { text: `Expected ${formatDate(date)}`, tone: "calm" };
  if (days < 0) {
    return {
      text: `Overdue by ${plural(-days, "day")} · ${formatDate(date)}`,
      tone: "late"
    };
  }
  if (days === 0) return { text: "Due today", tone: "soon" };
  if (days === 1) return { text: `Due tomorrow · ${formatDate(date)}`, tone: "soon" };
  if (days <= 7) {
    return { text: `Due in ${plural(days, "day")} · ${formatDate(date)}`, tone: "soon" };
  }

  return { text: `Due ${formatDate(date)}`, tone: "calm" };
}
