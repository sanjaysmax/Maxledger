import type { CashDistribution } from "../types";

/**
 * The clients already used on events, so one can be picked again instead of
 * typed. Same name in any letter case counts once, shown as it was written on
 * the most recent event. Most recently used first.
 */
export function clientOptions(events: CashDistribution[]): string[] {
  const latest = new Map<string, { name: string; date: string; updatedAt: number }>();

  for (const event of events) {
    const name = event.clientName?.trim();
    if (!name) continue;

    const key = name.toLowerCase();
    const date = event.eventAttendedDate || "";
    const seen = latest.get(key);

    if (
      !seen ||
      date > seen.date ||
      (date === seen.date && event.updatedAt > seen.updatedAt)
    ) {
      latest.set(key, { name, date, updatedAt: event.updatedAt });
    }
  }

  return [...latest.values()]
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        b.updatedAt - a.updatedAt ||
        a.name.localeCompare(b.name)
    )
    .map((item) => item.name);
}

/** The clients to show as choices: those matching what is typed, at most `limit`. */
export function matchingClients(
  clients: string[],
  typed: string,
  limit = 12
): string[] {
  const query = typed.trim().toLowerCase();
  const matches = query
    ? clients.filter((name) => name.toLowerCase().includes(query))
    : clients;

  return matches.slice(0, limit);
}
