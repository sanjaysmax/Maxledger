/**
 * What the Recurring section lists as "Upcoming". Pure: it only reads the
 * entries it is given and never saves anything.
 */
import type { RecurringEntry } from "../../types";
import { addDays } from "./recurrence";

/**
 * Active entries due within `days` days (overdue ones included), soonest first.
 * Entries in `skipIds` (already shown under "Waiting for you") are left out so
 * the same entry is not listed twice.
 */
export function upcomingEntries(
  entries: readonly RecurringEntry[],
  today: string,
  days: number,
  limit: number,
  skipIds: ReadonlySet<string>
): RecurringEntry[] {
  const end = addDays(today, days);

  return entries
    .filter(
      item =>
        item.status === "active" &&
        item.nextDueDate !== "" &&
        item.nextDueDate <= end &&
        !skipIds.has(item.id)
    )
    .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate))
    .slice(0, limit);
}
