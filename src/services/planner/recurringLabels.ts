import type {
  RecurrenceFrequency,
  RecurrenceUnit,
  RecurringEntry,
  RecurringStatus
} from "../../types";
import { daysBetween } from "../dates/dates";
import { formatDate } from "../money/format";

export const FREQUENCY_LABELS: Record<RecurrenceFrequency, string> = {
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
  quarterly: "Quarterly (every 3 months)",
  half_yearly: "Half-yearly (every 6 months)",
  yearly: "Yearly",
  custom: "Custom interval"
};

export const UNIT_LABELS: Record<RecurrenceUnit, string> = {
  days: "Days",
  weeks: "Weeks",
  months: "Months",
  years: "Years"
};

export function describeFrequency(item: RecurringEntry): string {
  if (item.frequency !== "custom") return FREQUENCY_LABELS[item.frequency].split(" (")[0];

  const unit = (item.intervalUnit ?? "days").slice(0, -1);
  const count = item.interval ?? 1;

  return count === 1 ? `Every ${unit}` : `Every ${count} ${unit}s`;
}

export const STATUS_LABEL: Record<RecurringStatus, string> = {
  active: "Active",
  paused: "Paused",
  completed: "Completed"
};

/** Overdue is red and due-soon is amber; both also say so in words. */
export const NEXT_BADGE = {
  late: "mx-badge--bad",
  soon: "mx-badge--warn",
  calm: ""
} as const;

/** The next-due line: how soon it is, how urgent it looks, and the date. */
export function nextDueInfo(
  nextDueDate: string,
  todayText: string
): { text: string; tone: "late" | "soon" | "calm" } {
  const days = daysBetween(todayText, nextDueDate);
  const date = formatDate(nextDueDate);

  if (Number.isNaN(days)) return { text: `Next ${date}`, tone: "calm" };
  if (days < 0) {
    return {
      text: `Overdue by ${-days} day${days === -1 ? "" : "s"} · ${date}`,
      tone: "late"
    };
  }
  if (days === 0) return { text: `Due today · ${date}`, tone: "soon" };
  if (days === 1) return { text: `Tomorrow · ${date}`, tone: "soon" };
  if (days <= 7) return { text: `In ${days} days · ${date}`, tone: "soon" };

  return { text: `Next ${date}`, tone: "calm" };
}
