import type { CashDistribution, TeamMember } from "../../types";
import { eventAllocated, eventPaid, eventPending } from "./distributionMath";
import { sumMoney } from "../money/money";

/** Money across a set of events. */
export type EventTotals = { allocated: number; paid: number; pending: number };

/** What was allocated, what has been paid and what is still pending. */
export function totalsForEvents(events: CashDistribution[]): EventTotals {
  return {
    allocated: sumMoney(events.map(eventAllocated)),
    paid: sumMoney(events.map(eventPaid)),
    pending: sumMoney(events.map(eventPending))
  };
}

/** One payment made to a team member, with the event and member it belongs to. */
export type ReportPayment = {
  eventName: string;
  memberName: string;
  amount: number;
  paidDate: string;
  referenceNote: string;
};

/** Every payment in the events, event by event and member by member. */
export function paymentsInEvents(events: CashDistribution[]): ReportPayment[] {
  return events.flatMap(event =>
    event.members.flatMap(member =>
      (member.payments || []).map(payment => ({
        eventName: event.eventName,
        memberName: member.memberName,
        amount: payment.amount,
        paidDate: payment.paidDate,
        referenceNote: payment.referenceNote || ""
      }))
    )
  );
}

/**
 * People who can be picked for a member export: the current team plus anyone
 * who still appears in event history after being removed. Sorted by name.
 */
export function memberOptionsFor(
  teamMembers: TeamMember[],
  events: CashDistribution[]
): { id: string; name: string }[] {
  const people = new Map<string, string>();

  teamMembers.forEach(person => people.set(person.id, person.name));

  events.forEach(event =>
    event.members.forEach(member => {
      if (!people.has(member.teamMemberId)) {
        people.set(member.teamMemberId, member.memberName);
      }
    })
  );

  return Array.from(people, ([id, name]) => ({ id, name })).sort((a, b) =>
    a.name.localeCompare(b.name)
  );
}
