/** Excel sheets for Cash Distribution events. */
import type { CashDistribution } from "../../types";
import {
  eventAllocated,
  eventPaid,
  eventPending,
  memberPaid,
  memberPending
} from "../cash/distributionMath";
import { formatDateTime12, formatTime12 } from "../money/format";
import { addMoney, round2, sumMoney } from "../money/money";
import type { SheetDefinition } from "./xlsx";

const sum = sumMoney;

/** `pending` is added up per member, so one person's overpayment never hides another's. */
function statusFor(pending: number, paid: number): string {
  if (pending <= 0) return "Paid";
  if (paid > 0) return "Partially paid";
  return "Unpaid";
}

/* ------------------------------------------------------------------ */
/* Cash distribution                                                   */
/* ------------------------------------------------------------------ */

export function cashDistributionSheets(
  events: CashDistribution[],
  label: string
): SheetDefinition[] {
  const sorted = [...events].sort((a, b) =>
    (a.eventAttendedDate || "").localeCompare(b.eventAttendedDate || "")
  );

  const allocated = sum(sorted.map(eventAllocated));
  const paid = sum(sorted.map(eventPaid));
  const pending = sum(sorted.map(eventPending));

  const summary: SheetDefinition = {
    name: "Summary",
    headers: [
      "Period",
      "Generated",
      "Events",
      "Total Allocated",
      "Total Paid",
      "Total Pending",
      "Collection %"
    ],
    rows: [
      [
        label,
        formatDateTime12(),
        sorted.length,
        allocated,
        paid,
        pending,
        allocated > 0 ? round2(Math.min(100, (paid / allocated) * 100)) : 0
      ]
    ],
    moneyColumns: [3, 4, 5]
  };

  const eventSheet: SheetDefinition = {
    name: "Events",
    headers: [
      "Event",
      "Category",
      "Event Date",
      "Expected Payment Date",
      "Location",
      "Client (Sender)",
      "In Time",
      "Out Time",
      "Team Members",
      "Allocated",
      "Paid",
      "Pending",
      "Status",
      "Notes"
    ],
    rows: sorted.map(event => [
      event.eventName,
      event.category || "",
      event.eventAttendedDate || "",
      event.expectedPaymentDate || "",
      event.location || "",
      event.clientName || "",
      formatTime12(event.inTime),
      formatTime12(event.outTime),
      event.members.length,
      eventAllocated(event),
      eventPaid(event),
      eventPending(event),
      statusFor(eventPending(event), eventPaid(event)),
      event.notes || ""
    ]),
    moneyColumns: [9, 10, 11],
    dateColumns: [2, 3]
  };

  const memberSheet: SheetDefinition = {
    name: "Event Members",
    headers: [
      "Event",
      "Category",
      "Event Date",
      "Team Member",
      "Allocated",
      "Paid",
      "Pending",
      "Status"
    ],
    rows: sorted.flatMap(event =>
      event.members.map(member => [
        event.eventName,
        event.category || "Uncategorised",
        event.eventAttendedDate || "",
        member.memberName,
        Number(member.allocatedAmount || 0),
        memberPaid(member),
        memberPending(member),
        statusFor(memberPending(member), memberPaid(member))
      ])
    ),
    moneyColumns: [4, 5, 6],
    dateColumns: [2]
  };

  const paymentSheet: SheetDefinition = {
    name: "Payments",
    headers: [
      "Event",
      "Category",
      "Event Date",
      "Team Member",
      "Payment Date",
      "Amount",
      "Note"
    ],
    rows: sorted.flatMap(event =>
      event.members.flatMap(member =>
        (member.payments || []).map(payment => [
          event.eventName,
          event.category || "Uncategorised",
          event.eventAttendedDate || "",
          member.memberName,
          payment.paidDate || "",
          Number(payment.amount || 0),
          payment.referenceNote || ""
        ])
      )
    ),
    moneyColumns: [5],
    dateColumns: [2, 4]
  };

  const people: Record<
    string,
    { name: string; events: number; allocated: number; paid: number; pending: number }
  > = {};

  sorted.forEach(event =>
    event.members.forEach(member => {
      const key = member.teamMemberId || member.memberName;

      people[key] = people[key] || {
        name: member.memberName,
        events: 0,
        allocated: 0,
        paid: 0,
        pending: 0
      };

      people[key].events += 1;
      people[key].allocated = addMoney(people[key].allocated, member.allocatedAmount);
      people[key].paid = addMoney(people[key].paid, memberPaid(member));
      people[key].pending = addMoney(people[key].pending, memberPending(member));
    })
  );

  const teamSheet: SheetDefinition = {
    name: "By Team Member",
    headers: ["Team Member", "Events", "Allocated", "Paid", "Pending", "Status"],
    rows: Object.values(people)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(person => [
        person.name,
        person.events,
        round2(person.allocated),
        round2(person.paid),
        person.pending,
        statusFor(person.pending, person.paid)
      ]),
    moneyColumns: [2, 3, 4]
  };

  // Totals for each event category, e.g. Wedding or Birthday.
  const categories: Record<
    string,
    { events: number; allocated: number; paid: number; pending: number }
  > = {};

  sorted.forEach(event => {
    const key = event.category || "Uncategorised";

    categories[key] = categories[key] || { events: 0, allocated: 0, paid: 0, pending: 0 };
    categories[key].events += 1;
    categories[key].allocated = addMoney(
      categories[key].allocated,
      eventAllocated(event)
    );
    categories[key].paid = addMoney(categories[key].paid, eventPaid(event));
    categories[key].pending = addMoney(categories[key].pending, eventPending(event));
  });

  const categorySheet: SheetDefinition = {
    name: "By Category",
    headers: ["Category", "Events", "Allocated", "Paid", "Pending", "Status"],
    rows: Object.entries(categories)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, item]) => [
        name,
        item.events,
        round2(item.allocated),
        round2(item.paid),
        item.pending,
        statusFor(item.pending, item.paid)
      ]),
    moneyColumns: [2, 3, 4]
  };

  return [summary, eventSheet, categorySheet, memberSheet, paymentSheet, teamSheet];
}
