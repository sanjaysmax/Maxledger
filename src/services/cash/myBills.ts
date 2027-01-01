import type { CashDistribution, MyBill, PendingPayment, Transaction } from "../../types";
import { parseAllocation } from "../money/amountInput";
import { sumMoney } from "../money/money";
import { splitClients } from "./clientList";
import { NO_CLIENT, scopeEventsInPeriod, type ExportScope } from "./cashExportScope";
import { eventsInRange, type PeriodRange } from "../dates/periodRange";
import { compareByExpectedDate, eventPending } from "./distributionMath";
import { walletDue } from "./walletPayment";
import { remainingAmount } from "../pending/pendingMath";

const TEXT_FIELDS = [
  "clientName",
  "eventName",
  "location",
  "date",
  "inTime",
  "outTime",
  "note"
] as const;

export type BillTextField = (typeof TEXT_FIELDS)[number];

/** A bill as it sits in the input boxes. */
export type BillDraft = Record<BillTextField, string> & {
  myAmount: string;
  members: { id: string; name: string; amount: string }[];
};

/** My payment plus every member's amount. A blank amount counts as nothing. */
export const billTotal = (bill: Pick<MyBill, "myAmount" | "members">): number =>
  sumMoney([bill.myAmount, ...bill.members.map(member => member.amount)]);

/** Events where money I paid from my wallet has not come back yet. */
export function waitingEventIds(
  events: CashDistribution[],
  transactions: Transaction[],
  pendingPayments: readonly PendingPayment[]
): Set<string> {
  const wallet = transactions.filter(item => item.walletPaymentId);

  return new Set(
    events
      .filter(event => walletDue(event, wallet, pendingPayments).length > 0)
      .map(event => event.id)
  );
}

/** The events that have a bill: a member is unpaid, or wallet money is still due. */
export function billEvents(
  events: CashDistribution[],
  transactions: Transaction[],
  pendingPayments: readonly PendingPayment[]
): CashDistribution[] {
  const waiting = waitingEventIds(events, transactions, pendingPayments);

  return events
    .filter(event => eventPending(event) > 0 || waiting.has(event.id))
    .sort((a, b) => compareByExpectedDate(a, b, waiting));
}

/**
 * Pending payments with money still due that belong to no event, earliest
 * expected date first. A link to a deleted event counts as no link.
 */
export function unlinkedPending(
  payments: PendingPayment[],
  events: CashDistribution[]
): PendingPayment[] {
  const eventIds = new Set(events.map(event => event.id));
  const dateKey = (payment: PendingPayment) => payment.expectedDate || "9999";

  return payments
    .filter(
      payment =>
        !payment.walletPaymentId &&
        !eventIds.has(payment.distributionId ?? "") &&
        payment.status !== "cancelled" &&
        remainingAmount(payment) > 0
    )
    .sort((a, b) => dateKey(a).localeCompare(dateKey(b)));
}

/** The date a pending payment is filtered by: the event date, else the expected date. */
export const pendingDate = (payment: PendingPayment): string =>
  payment.eventAttendedDate || payment.expectedDate;

/**
 * The pending payments to export with the bills. They have no event category,
 * so a category export leaves them out.
 */
export function scopePending(
  payments: PendingPayment[],
  scope: ExportScope,
  period: PeriodRange | null
): PendingPayment[] {
  if (scope.mode === "category") return [];

  const dated = payments.map(payment => ({
    payment,
    eventAttendedDate: pendingDate(payment)
  }));
  const inPeriod = (period ? eventsInRange(dated, period) : dated).map(
    item => item.payment
  );

  if (scope.mode !== "client") return inPeriod;

  const wanted = new Set((scope.clients || []).map(name => name.toLowerCase()));

  return inPeriod.filter(payment => {
    const names = splitClients(payment.clientName);

    return names.length === 0
      ? wanted.has(NO_CLIENT)
      : names.some(name => wanted.has(name.toLowerCase()));
  });
}

/** Events with a saved bill that no longer have an open one, newest first. */
export function settledEvents(
  events: CashDistribution[],
  bills: MyBill[],
  open: CashDistribution[]
): CashDistribution[] {
  const saved = new Set(bills.map(bill => bill.id));
  const unsettled = new Set(open.map(event => event.id));

  return events
    .filter(event => saved.has(event.id) && !unsettled.has(event.id))
    .sort((a, b) => (b.eventAttendedDate || "").localeCompare(a.eventAttendedDate || ""));
}

const eventText = (event: CashDistribution): Record<BillTextField, string> => ({
  clientName: event.clientName || "",
  eventName: event.eventName,
  location: event.location || "",
  date: event.eventAttendedDate || "",
  inTime: event.inTime || "",
  outTime: event.outTime || "",
  note: "" // event notes are private, so a bill's note starts blank
});

const amountText = (amount?: number): string =>
  amount === undefined ? "" : String(amount);

/** What the boxes show: the saved edit, else the event's text. Amounts start blank. */
export function billDraft(event: CashDistribution, saved?: MyBill): BillDraft {
  const source = eventText(event);

  for (const field of TEXT_FIELDS) source[field] = saved?.[field] || source[field];

  return {
    ...source,
    myAmount: amountText(saved?.myAmount),
    members: event.members.map(member => {
      const line = saved?.members.find(item => item.id === member.id);

      return {
        id: member.id,
        name: line?.name || member.memberName,
        amount: amountText(line?.amount)
      };
    })
  };
}

/** A kept draft laid over the current one, so a member added since still shows. */
export const restoreDraft = (current: BillDraft, kept: BillDraft): BillDraft => ({
  ...kept,
  members: current.members.map(
    member => kept.members.find(line => line.id === member.id) ?? member
  )
});

/** The amount in a box, or null. A third decimal is refused, not rounded away. */
const boxAmount = (text: string): number | null =>
  /\.\d{3}/.test(text) ? null : parseAllocation(text);

/** True when something is typed that is not a usable amount. */
export const isBadAmount = (text: string): boolean =>
  text.trim() !== "" && boxAmount(text) === null;

export const draftTotal = (draft: BillDraft): number =>
  billTotal({
    myAmount: boxAmount(draft.myAmount) ?? undefined,
    members: draft.members.map(member => ({
      id: member.id,
      amount: boxAmount(member.amount) ?? undefined
    }))
  });

/** The record to save. Text that matches the event is left out, so it keeps following it. */
export function draftToBill(
  event: CashDistribution,
  draft: BillDraft,
  createdAt: number
): MyBill {
  const source = eventText(event);
  const bill: MyBill = {
    id: event.id,
    createdAt,
    updatedAt: createdAt,
    members: draft.members.map(line => {
      const name = line.name.trim();
      const amount = parseAllocation(line.amount);
      const original = event.members.find(member => member.id === line.id)?.memberName;

      return {
        id: line.id,
        ...(name && name !== original ? { name } : {}),
        ...(amount === null ? {} : { amount })
      };
    })
  };

  for (const field of TEXT_FIELDS) {
    const value = draft[field].trim();

    if (value && value !== source[field]) bill[field] = value;
  }

  const myAmount = parseAllocation(draft.myAmount);

  if (myAmount !== null) bill.myAmount = myAmount;

  return bill;
}

/**
 * The bills to export. It filters on what each bill shows, so a saved client
 * name or date counts, not only the event's.
 */
export function scopeBills(
  events: CashDistribution[],
  bills: MyBill[],
  scope: ExportScope,
  period: PeriodRange | null
): { drafts: BillDraft[]; label: string } {
  const shown = events.map(event => {
    const saved = bills.find(bill => bill.id === event.id);

    return {
      ...event,
      clientName: saved?.clientName || event.clientName,
      eventAttendedDate: saved?.date || event.eventAttendedDate
    };
  });
  const picked = scopeEventsInPeriod(shown, scope, period);

  return {
    drafts: picked.events.map(event =>
      billDraft(
        event,
        bills.find(bill => bill.id === event.id)
      )
    ),
    label: picked.label === "All events" ? "All bills" : picked.label
  };
}
