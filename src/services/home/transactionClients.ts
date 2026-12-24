import type { CashDistribution, PendingPayment, Transaction } from "../../types";
import { NO_CLIENT } from "../cash/cashExportScope";
import { splitClients } from "../cash/clientList";

/**
 * Finds the clients of a ledger entry. Income takes them from the pending
 * payment it came from (or that payment's event). An event expense takes them
 * from its event. Any other entry has no client.
 */
export function buildClientLookup(
  payments: PendingPayment[],
  events: CashDistribution[]
): (item: Transaction) => string[] {
  const paymentById = new Map(payments.map(item => [item.id, item]));
  const eventById = new Map(events.map(item => [item.id, item]));

  return item => {
    const payment = item.paymentId ? paymentById.get(item.paymentId) : undefined;
    const eventId = item.distributionId || payment?.distributionId;
    const own = payment ? splitClients(payment.clientName) : [];

    if (own.length > 0) return own;
    return splitClients(eventId ? eventById.get(eventId)?.clientName : undefined);
  };
}

/** Client names for an export, keyed by transaction id ("Ram, Krishna"). Entries with none are left out. */
export type ClientLabels = ReadonlyMap<string, string>;

/** The "Client" cell of one entry in an export. Empty when it has no client. */
export const clientCell = (labels: ClientLabels | undefined, id: string): string =>
  labels?.get(id) ?? "";

/** Builds the labels for a list of entries. */
export function buildClientLabels(
  items: Transaction[],
  clientsOf: (item: Transaction) => string[]
): ClientLabels {
  const labels = new Map<string, string>();

  for (const item of items) {
    const names = clientsOf(item);
    if (names.length > 0) labels.set(item.id, names.join(", "));
  }

  return labels;
}

/** Every client found on these entries, A to Z. */
export function clientsInEntries(
  items: Transaction[],
  clientsOf: (item: Transaction) => string[]
): string[] {
  const names = new Map<string, string>();

  for (const item of items) {
    for (const name of clientsOf(item)) {
      if (!names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
    }
  }

  return [...names.values()].sort((a, b) => a.localeCompare(b));
}

/** Whether an entry belongs to any picked client. NO_CLIENT picks entries with none. */
export function matchesClientSelection(clients: string[], picked: string[]): boolean {
  if (clients.length === 0) return picked.includes(NO_CLIENT);

  const wanted = new Set(picked.map(name => name.toLowerCase()));
  return clients.some(name => wanted.has(name.toLowerCase()));
}
