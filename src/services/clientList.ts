/** Anything with a client: an event or a pending payment. */
export interface HasClient {
  clientName?: string;
  eventAttendedDate?: string;
  updatedAt: number;
}

/** The clients on one event: "Ram, Krishna" is two clients. Each once, in order. */
export function splitClients(value?: string): string[] {
  const seen = new Set<string>();
  const names: string[] = [];

  for (const part of (value || "").split(",")) {
    const name = part.replace(/\s+/g, " ").trim();
    if (name && !seen.has(name.toLowerCase())) {
      seen.add(name.toLowerCase());
      names.push(name);
    }
  }

  return names;
}

/** The text stored on an event for its clients. */
export const joinClients = (names: string[]) => names.join(", ");

/**
 * The clients already used on events, so one can be picked again instead of
 * typed. Same name in any letter case counts once, shown as it was written on
 * the most recent event. Most recently used first.
 */
export function clientOptions(events: HasClient[]): string[] {
  const latest = new Map<string, { name: string; date: string; updatedAt: number }>();

  for (const event of events) {
    for (const name of splitClients(event.clientName)) {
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
