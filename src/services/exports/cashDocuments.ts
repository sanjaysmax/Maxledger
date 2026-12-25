/**
 * HTML for the cash distribution report and the two receipts.
 * All three are built on the shared template in reportTemplate.ts.
 */
import type {
  CashDistribution,
  DistributionMember,
  DistributionPayment
} from "../../types";
import { addMoney, subMoney, sumMoney } from "../money/money";
import {
  eventAllocated,
  eventPaid,
  eventPending,
  eventStatus,
  memberPaid,
  memberPending,
  memberStatus,
  statusLabel
} from "../cash/distributionMath";
import { escapeHtml, formatDate, formatTime12, money, today } from "../money/format";
import {
  bannerHeader,
  brandHeader,
  footer,
  htmlDocument,
  row,
  summaryCards,
  table
} from "./reportTemplate";
import { buildTeamList, eventTeamDetails, sortEventsForTeamList } from "../cash/teamList";

/** One line per recorded payment: "Rs. 2,000 - 3 Nov 2026 - note". */
export function paymentHistoryLines(member: DistributionMember): string[] {
  return (member.payments || []).map(payment =>
    [money(payment.amount), formatDate(payment.paidDate), payment.referenceNote]
      .filter(Boolean)
      .join(" - ")
  );
}

/** "In: 9:00 AM   Out: 6:30 PM". A missing time shows as a dash. */
export function eventTimesLabel(event: CashDistribution): string {
  return `In: ${formatTime12(event.inTime) || "-"}   Out: ${formatTime12(event.outTime) || "-"}`;
}

/** Each person's totals across the events, most still pending first. */
export function teamMemberTotals(source: CashDistribution[]) {
  const people = new Map<
    string,
    { name: string; events: number; allocated: number; paid: number; pending: number }
  >();

  for (const event of source) {
    for (const member of event.members) {
      const key = member.teamMemberId || member.memberName;
      const total = people.get(key) ?? {
        name: member.memberName,
        events: 0,
        allocated: 0,
        paid: 0,
        pending: 0
      };
      total.events += 1;
      total.allocated = addMoney(total.allocated, member.allocatedAmount);
      total.paid = addMoney(total.paid, memberPaid(member));
      total.pending = addMoney(total.pending, memberPending(member));
      people.set(key, total);
    }
  }

  return [...people.values()].sort(
    (a, b) => b.pending - a.pending || a.name.localeCompare(b.name)
  );
}

/** Report covering one or more events: overview, then a section per event. */
export function buildCashDistributionReportHtml(
  source: CashDistribution[],
  label: string
): string {
  const totals = {
    allocated: sumMoney(source.map(eventAllocated)),
    paid: sumMoney(source.map(eventPaid)),
    pending: sumMoney(source.map(eventPending))
  };

  const people = teamMemberTotals(source);
  const memberSummary =
    source.length > 1 && people.length > 0
      ? `<section class="panel">
          <div class="panel-heading"><div><h2>Team member summary</h2></div></div>
          ${table({
            headers: ["Team member", "Events", "Allocated", "Paid", "Pending"],
            rows: people
              .map(person =>
                row([
                  escapeHtml(person.name),
                  String(person.events),
                  money(person.allocated),
                  money(person.paid),
                  money(person.pending)
                ])
              )
              .join("")
          })}
        </section>`
      : "";

  const overview =
    source.length > 1
      ? `<section class="panel">
          <div class="panel-heading"><div><h2>Events overview</h2>
          <p>${source.length} events</p></div></div>
          ${table({
            headers: [
              "Event",
              "Date",
              "Expected",
              "In",
              "Out",
              "Allocated",
              "Paid",
              "Pending",
              "Status"
            ],
            rows: source
              .map(event =>
                row([
                  escapeHtml(event.eventName),
                  escapeHtml(formatDate(event.eventAttendedDate)),
                  escapeHtml(
                    event.expectedPaymentDate
                      ? formatDate(event.expectedPaymentDate)
                      : "-"
                  ),
                  escapeHtml(formatTime12(event.inTime) || "-"),
                  escapeHtml(formatTime12(event.outTime) || "-"),
                  money(eventAllocated(event)),
                  money(eventPaid(event)),
                  money(eventPending(event)),
                  escapeHtml(statusLabel(eventStatus(event)))
                ])
              )
              .join("")
          })}
        </section>`
      : "";

  const eventSections = source
    .map(event => {
      const members = event.members
        .map(member => {
          const history = paymentHistoryLines(member);

          return row(
            [
              escapeHtml(member.memberName),
              money(member.allocatedAmount),
              money(memberPaid(member)),
              money(memberPending(member)),
              history.length
                ? history.map(escapeHtml).join("<br />")
                : "No payment recorded",
              escapeHtml(statusLabel(memberStatus(member)))
            ],
            ["", "", "", "", "history", ""]
          );
        })
        .join("");

      const where = [
        event.expectedPaymentDate
          ? `Expected ${formatDate(event.expectedPaymentDate)}`
          : "",
        event.category,
        event.clientName ? `Client ${event.clientName}` : "",
        event.location
      ]
        .filter(Boolean)
        .map(part => ` · ${escapeHtml(part)}`)
        .join("");

      return `
        <section class="panel">
          <div class="panel-heading">
            <div>
              <h2>${escapeHtml(event.eventName)}</h2>
              <p>${escapeHtml(formatDate(event.eventAttendedDate))}${where}</p>
              <p>${escapeHtml(eventTimesLabel(event))}</p>
              <p>Paid ${money(eventPaid(event))} · Pending ${money(eventPending(event))}</p>
            </div>
            <div class="panel-total">${money(eventAllocated(event))}</div>
          </div>
          ${table({
            headers: [
              "Team Member",
              "Allocated",
              "Paid",
              "Pending",
              "Payment History",
              "Status"
            ],
            rows: members
          })}
        </section>`;
    })
    .join("");

  const body = `
    ${bannerHeader(`Cash Distribution Report · ${label} · ${today()}`)}
    ${summaryCards([
      { label: "Total Allocated", value: money(totals.allocated) },
      { label: "Total Paid", value: money(totals.paid) },
      { label: "Total Pending", value: money(totals.pending) }
    ])}
    ${memberSummary}
    ${overview}
    ${eventSections}
  `;

  return htmlDocument({
    title: "Cash Distribution",
    theme: "navy",
    body
  });
}

export function paymentReceiptReference(payment: DistributionPayment): string {
  return `ML-${
    String(payment.id || "")
      .slice(0, 8)
      .toUpperCase() || "PAYMENT"
  }`;
}

export function eventReceiptReference(event: CashDistribution): string {
  return `ML-EVENT-${String(event.id).slice(0, 8).toUpperCase()}`;
}

/** Receipt for a single payment made to a team member. */
export function buildPaymentReceiptHtml(
  event: CashDistribution,
  member: DistributionMember,
  payment: DistributionPayment
): string {
  const payments = member.payments || [];
  const paymentIndex = payments.findIndex(item => item.id === payment.id);
  const cumulativePaid = sumMoney(
    payments
      .slice(0, paymentIndex >= 0 ? paymentIndex + 1 : payments.length)
      .map(item => item.amount)
  );
  const remainingBalance = Math.max(0, subMoney(member.allocatedAmount, cumulativePaid));

  const detail = (label: string, value: string) =>
    row([escapeHtml(label), escapeHtml(value)]);

  const body = `
    <main class="sheet">
      ${brandHeader({
        tagline: "Event cash distribution",
        label: "Payment Receipt",
        reference: `Receipt ref: ${paymentReceiptReference(payment)}`
      })}

      <section class="amount-block">
        <span>Payment received by team member</span>
        <strong>${money(payment.amount)}</strong>
      </section>

      <h2>Payment details</h2>
      <table class="details"><tbody>
        ${detail("Team member", member.memberName)}
        ${detail("Event", event.eventName)}
        ${detail("Event date", formatDate(event.eventAttendedDate))}
        ${event.clientName ? detail("Client (sender)", event.clientName) : ""}
        ${detail("Location", event.location || "—")}
        ${detail("Payment date", formatDate(payment.paidDate))}
        ${detail("Payment reference / note", payment.referenceNote || "—")}
      </tbody></table>

      <h2>Allocation summary</h2>
      <div class="balance">
        <div class="balance-row"><span>Total allocated</span><strong>${money(member.allocatedAmount)}</strong></div>
        <div class="balance-row"><span>Total paid up to this receipt</span><strong>${money(cumulativePaid)}</strong></div>
        <div class="balance-row"><span>Remaining balance</span><strong>${money(remainingBalance)}</strong></div>
      </div>

      <div class="note">
        This receipt records a saved payment entry. Keep it for your records.
      </div>
      ${footer([`Generated on ${formatDate(today())}`])}
    </main>
  `;

  return htmlDocument({
    title: `Payment Receipt - ${event.eventName}`,
    theme: "receipt",
    body,
    sheetWidth: 720
  });
}

/** Receipt for a whole event: totals plus every member's payments. */
export function buildEventReceiptHtml(event: CashDistribution): string {
  const memberRows = event.members
    .map(member => {
      const payments = member.payments || [];

      const history = payments.length
        ? payments
            .map(
              payment => `
              <div class="payment-entry">
                <strong>${money(payment.amount)}</strong>
                <span>${escapeHtml(formatDate(payment.paidDate))}</span>
                ${
                  payment.referenceNote
                    ? `<small>${escapeHtml(payment.referenceNote)}</small>`
                    : ""
                }
              </div>`
            )
            .join("")
        : `<span class="no-payment">No payment recorded</span>`;

      return row([
        escapeHtml(member.memberName),
        money(member.allocatedAmount),
        money(memberPaid(member)),
        history,
        money(memberPending(member)),
        escapeHtml(statusLabel(memberStatus(member)))
      ]);
    })
    .join("");

  const body = `
    ${bannerHeader(`Event Receipt · ${event.eventName} · ${today()}`)}
    <section class="panel">
      <div class="panel-heading"><div>
        <h2>${escapeHtml(event.eventName)}</h2>
        <p>${escapeHtml(formatDate(event.eventAttendedDate))}${event.location ? ` · ${escapeHtml(event.location)}` : ""}${event.category ? ` · ${escapeHtml(event.category)}` : ""}</p>
        <p>${escapeHtml(eventTimesLabel(event))}</p>
        <p>Ref ${escapeHtml(eventReceiptReference(event))}</p>
      </div></div>
    </section>
    ${summaryCards([
      { label: "Total Allocated", value: money(eventAllocated(event)) },
      { label: "Total Paid", value: money(eventPaid(event)) },
      { label: "Outstanding Balance", value: money(eventPending(event)) }
    ])}
    <section class="panel">
      <div class="panel-heading"><div><h2>Team Payment Breakdown</h2></div></div>
      ${table({
        headers: [
          "Team Member",
          "Allocated",
          "Paid",
          "Payment History",
          "Pending",
          "Status"
        ],
        rows: memberRows,
        numeric: true
      })}
    </section>
  `;

  return htmlDocument({
    title: `Event Receipt - ${event.eventName}`,
    theme: "navy",
    body
  });
}

/**
 * The team list, event by event: each event with its details and the people on
 * it. Amounts only when asked.
 */
export function buildTeamListReportHtml(
  events: CashDistribution[],
  label: string,
  includeAmounts: boolean
): string {
  const sorted = sortEventsForTeamList(events);

  const sections = sorted
    .map(event => {
      const details = eventTeamDetails(event)
        .map(
          ([name, value]) =>
            `<p>${escapeHtml(name)}: <strong>${escapeHtml(value)}</strong></p>`
        )
        .join("");

      const people = event.members.length
        ? table({
            headers: includeAmounts
              ? ["#", "Team Member", "Allocated", "Paid", "Pending"]
              : ["#", "Team Member"],
            rows: event.members
              .map((member, index) =>
                row(
                  includeAmounts
                    ? [
                        String(index + 1),
                        escapeHtml(member.memberName),
                        money(member.allocatedAmount),
                        money(memberPaid(member)),
                        money(memberPending(member))
                      ]
                    : [String(index + 1), escapeHtml(member.memberName)]
                )
              )
              .join("")
          })
        : "<p>No team members on this event.</p>";

      return `<section class="panel">
        <div class="panel-heading"><div>
          <h2>${escapeHtml(event.eventName)}</h2>
          ${details}
        </div></div>
        ${people}
      </section>`;
    })
    .join("");

  const body = `
    ${bannerHeader(`Team List · ${label} · ${today()}`)}
    ${summaryCards([
      { label: "Team Members", value: String(buildTeamList(sorted).length) },
      { label: "Events", value: String(sorted.length) }
    ])}
    ${sections}
  `;

  return htmlDocument({
    title: `Team List - ${label}`,
    theme: "navy",
    body
  });
}

/** Event details plus the names of everyone on the team. No amounts. */
export function buildEventTeamListHtml(event: CashDistribution): string {
  const rows = event.members
    .map((member, index) => row([String(index + 1), escapeHtml(member.memberName)]))
    .join("");

  const body = `
    ${bannerHeader(`Team Members · ${event.eventName} · ${today()}`)}
    <section class="panel">
      <div class="panel-heading"><div>
        <h2>${escapeHtml(event.eventName)}</h2>
        <p>${escapeHtml(formatDate(event.eventAttendedDate))}${event.location ? ` · ${escapeHtml(event.location)}` : ""}${event.category ? ` · ${escapeHtml(event.category)}` : ""}</p>
        <p>${escapeHtml(eventTimesLabel(event))}</p>
      </div></div>
    </section>
    ${summaryCards([{ label: "Team Members", value: String(event.members.length) }])}
    <section class="panel">
      <div class="panel-heading"><div><h2>Team Members</h2></div></div>
      ${table({ headers: ["#", "Team Member"], rows })}
    </section>
  `;

  return htmlDocument({
    title: `Team List - ${event.eventName}`,
    theme: "navy",
    body
  });
}
