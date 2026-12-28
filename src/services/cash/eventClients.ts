import type { CashDistribution, EventClient, PendingPayment } from "../../types";
import { clientOptions, joinClients, splitClients } from "./clientList";

export const MAX_CLIENT_LENGTH = 100;

/** A client name has no comma, because the comma separates clients on an event. */
export const cleanClientName = (value: string) =>
  value
    .replace(/[,\s]+/g, " ")
    .trim()
    .slice(0, MAX_CLIENT_LENGTH);

/**
 * Id for a client found on an existing event. The same name gives the same id
 * on every device, so two devices that both find it end up with one record
 * after a sync.
 */
export function stableClientId(name: string): string {
  const clean = cleanClientName(name).toLowerCase();
  let hash = 0;
  for (let i = 0; i < clean.length; i += 1) {
    hash = (hash * 31 + clean.charCodeAt(i)) >>> 0;
  }
  const slug = clean
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `event-client-${slug}-${hash.toString(36)}`;
}

/**
 * The client list: the saved clients, plus every client already used on an
 * event or a pending payment, so old records show up without any set-up. A client the user deleted
 * (its id is in `deletedTransactionIds`) is not brought back.
 */
export function ensureEventClients(data: {
  eventClients?: EventClient[];
  cashDistributions?: CashDistribution[];
  pendingPayments?: PendingPayment[];
  deletedTransactionIds?: string[];
}): EventClient[] {
  const deleted = new Set(data.deletedTransactionIds || []);
  const result = Array.isArray(data.eventClients) ? [...data.eventClients] : [];
  const known = new Set(result.map(item => cleanClientName(item.name).toLowerCase()));

  for (const raw of clientOptions([
    ...(data.cashDistributions || []),
    ...(data.pendingPayments || [])
  ])) {
    const name = cleanClientName(raw);
    const key = name.toLowerCase();
    const id = stableClientId(name);
    if (!name || known.has(key) || deleted.has(id)) continue;

    known.add(key);
    result.push({ id, name, createdAt: 0, updatedAt: 0 });
  }

  return result;
}

/**
 * Copies with deleted clients taken out of `clientName`, for showing only.
 * The stored records keep the name. A client added again shows again.
 */
export function hideDeletedClients<T extends { clientName?: string }>(
  items: T[],
  deletedIds: string[] = [],
  saved: EventClient[] = []
): T[] {
  const deleted = new Set(deletedIds);
  const current = new Set(saved.map(item => cleanClientName(item.name).toLowerCase()));

  return items.map(item => {
    if (!item.clientName) return item;

    const names = splitClients(item.clientName);
    const shown = names.filter(
      name =>
        current.has(cleanClientName(name).toLowerCase()) ||
        !deleted.has(stableClientId(name))
    );

    return shown.length === names.length
      ? item
      : { ...item, clientName: joinClients(shown) };
  });
}

/** How many events use each client (keys are lower case). */
export function countEventsByClient(events: CashDistribution[]): Map<string, number> {
  const counts = new Map<string, number>();

  for (const event of events) {
    for (const name of splitClients(event.clientName)) {
      const key = name.toLowerCase();
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  }

  return counts;
}

/** Renames a client on every event or pending payment that uses it, keeping the other clients. */
export function renameClientOnEvents<
  T extends { clientName?: string; updatedAt: number }
>(events: T[], from: string, to: string, now: number): T[] {
  const key = cleanClientName(from).toLowerCase();

  return events.map(event => {
    const names = splitClients(event.clientName);
    if (!names.some(name => name.toLowerCase() === key)) return event;

    const renamed = names.map(name => (name.toLowerCase() === key ? to : name));
    return {
      ...event,
      clientName: joinClients(splitClients(joinClients(renamed))),
      updatedAt: now
    };
  });
}
