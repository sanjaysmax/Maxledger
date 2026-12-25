import type {
  CashDistribution,
  DistributionMember,
  DistributionPayment
} from "../../types";
import {
  eventAllocated,
  eventPaid,
  eventPending,
  memberPaid,
  memberPending,
  memberStatus,
  statusLabel
} from "../cash/distributionMath";
import { formatDate, formatDateTime12, money, moneyFixed, today } from "../money/format";
import { subMoney, sumMoney } from "../money/money";
import type { PdfWriter } from "./pdfWriter";
import {
  eventReceiptReference,
  eventTimesLabel,
  paymentReceiptReference
} from "./cashDocuments";
import { buildTeamList, eventTeamDetails, sortEventsForTeamList } from "../cash/teamList";

/* ---------- Receipts ---------- */

const RECEIPT_RULE = "#d9eee5";
const RECEIPT_TINT = "#effaf4";
const RECEIPT_NOTE = "#f7faf8";

export function drawPaymentReceipt(
  w: PdfWriter,
  event: CashDistribution,
  member: DistributionMember,
  payment: DistributionPayment
): void {
  const payments = member.payments || [];
  const index = payments.findIndex(item => item.id === payment.id);
  const cumulativePaid = sumMoney(
    payments.slice(0, index >= 0 ? index + 1 : payments.length).map(item => item.amount)
  );
  const remaining = Math.max(0, subMoney(member.allocatedAmount, cumulativePaid));

  w.brandHeader(
    "Event cash distribution",
    "Payment Receipt",
    `Receipt ref: ${paymentReceiptReference(payment)}`,
    RECEIPT_RULE
  );

  w.amountBlock("Payment received by team member", money(payment.amount), RECEIPT_TINT);

  w.heading("Payment details", false);

  const detail = (label: string, value: string) => [
    { text: label, color: w.colors.muted },
    { text: value, bold: true }
  ];

  w.table(
    [
      { header: "", weight: 42 },
      { header: "", weight: 58, align: "right" }
    ],
    [
      detail("Team member", member.memberName),
      detail("Event", event.eventName),
      detail("Event date", formatDate(event.eventAttendedDate)),
      ...(event.clientName ? [detail("Client (sender)", event.clientName)] : []),
      detail("Location", event.location || "—"),
      detail("Payment date", formatDate(payment.paidDate)),
      detail("Payment reference / note", payment.referenceNote || "—")
    ],
    { header: false, size: 9.5 }
  );

  w.heading("Allocation summary", false);
  w.balanceBox([
    ["Total allocated", money(member.allocatedAmount)],
    ["Total paid up to this receipt", money(cumulativePaid)],
    ["Remaining balance", money(remaining)]
  ]);

  w.note(
    "This receipt records a saved payment entry. Keep it for your records.",
    RECEIPT_NOTE
  );

  w.footer([`Generated on ${formatDate(today())}`]);
}

/**
 * The event's own details, in a section below the banner. The banner keeps only
 * the report title and when it was generated.
 */
function drawEventDetails(w: PdfWriter, event: CashDistribution): void {
  const detail = (label: string, value: string) => [
    { text: label, color: w.colors.muted },
    { text: value, bold: true }
  ];

  w.heading("Event details", false);
  w.table(
    [
      { header: "", weight: 30 },
      { header: "", weight: 70 }
    ],
    [
      detail("Date", formatDate(event.eventAttendedDate)),
      detail("Time", eventTimesLabel(event)),
      ...(event.clientName ? [detail("Client (sender)", event.clientName)] : []),
      detail("Location", event.location || "—"),
      ...(event.category ? [detail("Category", event.category)] : [])
    ],
    { header: false, size: 9.5 }
  );
}

export function drawEventReceipt(w: PdfWriter, event: CashDistribution): void {
  w.titleBlock([
    `Event Receipt - ${event.eventName}`,
    `Generated ${formatDateTime12()} · ${eventReceiptReference(event)}`
  ]);

  drawEventDetails(w, event);

  w.summaryCards([
    { label: "Total Allocated", value: money(eventAllocated(event)) },
    { label: "Total Paid", value: money(eventPaid(event)) },
    { label: "Outstanding Balance", value: money(eventPending(event)) }
  ]);

  w.heading("Team Payment Breakdown", false);

  w.table(
    [
      { header: "Team Member", weight: 20 },
      { header: "Allocated", weight: 14, align: "right" },
      { header: "Paid", weight: 14, align: "right" },
      { header: "Payment History", weight: 27 },
      { header: "Pending", weight: 14, align: "right" },
      { header: "Status", weight: 11 }
    ],
    event.members.map(member => {
      const history = (member.payments || []).length
        ? (member.payments || [])
            .map(payment =>
              [money(payment.amount), formatDate(payment.paidDate), payment.referenceNote]
                .filter(Boolean)
                .join(" - ")
            )
            .join("\n")
        : "No payment recorded";

      return [
        member.memberName,
        money(member.allocatedAmount),
        money(memberPaid(member)),
        { text: history, color: w.colors.muted },
        money(memberPending(member)),
        statusLabel(memberStatus(member))
      ];
    })
  );

  w.footer([`Generated on ${formatDate(today())}`]);
}

/**
 * The team list, event by event: each event with its date, in and out time,
 * client, location and the people on it. Amounts only when asked.
 */
export function drawTeamListReport(
  w: PdfWriter,
  events: CashDistribution[],
  label: string,
  includeAmounts: boolean
): void {
  const sorted = sortEventsForTeamList(events);

  w.titleBlock([`Team List - ${label}`, `Generated ${formatDateTime12()}`]);

  w.summaryCards([
    { label: "Team members", value: String(buildTeamList(sorted).length) },
    { label: "Events", value: String(sorted.length) }
  ]);

  for (const event of sorted) {
    const d = new Map(eventTeamDetails(event));
    const inTime = d.get("In time") || "-";
    const outTime = d.get("Out time") || "-";
    const times = inTime === "-" && outTime === "-" ? "-" : `${inTime} - ${outTime}`;

    // Without amounts the names run in two columns, so a team takes half the height.
    const nameRows = includeAmounts
      ? event.members.length
      : Math.ceil(event.members.length / 2);

    // Heading, details and the people (about 8 mm a row): keep them on one page when they fit.
    w.keepTogether(14 + 8.2 * 2 + 10 + 8.2 * (nameRows + 1));
    w.heading(`${event.eventName}  (${event.members.length})`, false);

    // Two label/value pairs per row: the details take two rows, not five.
    const label = (text: string) => ({ text, color: w.colors.muted });
    const value = (text: string) => ({ text, bold: true });
    w.table(
      [
        { header: "", weight: 15 },
        { header: "", weight: 35 },
        { header: "", weight: 17 },
        { header: "", weight: 33 }
      ],
      [
        [label("Date"), value(d.get("Date") || "-"), label("Time"), value(times)],
        [
          label("Client (sender)"),
          value(d.get("Client (sender)") || "-"),
          label("Location"),
          value(d.get("Location") || "-")
        ]
      ],
      { header: false, size: 9 }
    );

    if (event.members.length === 0) {
      w.paragraph("No team members on this event.");
      continue;
    }

    w.space(-2);
    if (includeAmounts) {
      w.table(
        [
          { header: "#", weight: 6 },
          { header: "Team Member", weight: 34 },
          { header: "Allocated", weight: 20, align: "right" },
          { header: "Paid", weight: 20, align: "right" },
          { header: "Pending", weight: 20, align: "right" }
        ],
        event.members.map((member, index) => [
          String(index + 1),
          { text: member.memberName, bold: true },
          moneyFixed(member.allocatedAmount),
          { text: moneyFixed(memberPaid(member)), color: w.colors.income },
          {
            text: moneyFixed(memberPending(member)),
            bold: memberPending(member) > 0,
            color: memberPending(member) > 0 ? w.colors.expense : undefined
          }
        ]),
        { size: 9 }
      );
    } else {
      // Read down the first column, then the second: 1-4 on the left, 5-7 on the right.
      const names = event.members.map(member => member.memberName);
      const half = Math.ceil(names.length / 2);
      w.table(
        [
          { header: "#", weight: 6 },
          { header: "Team Member", weight: 44 },
          { header: "#", weight: 6 },
          { header: "Team Member", weight: 44 }
        ],
        Array.from({ length: half }, (_, row) => {
          const right = row + half;
          return [
            String(row + 1),
            { text: names[row], bold: true },
            right < names.length ? String(right + 1) : "",
            { text: right < names.length ? names[right] : "", bold: true }
          ];
        }),
        { size: 9 }
      );
    }
    w.space(1);
  }
}

export function drawEventTeamList(w: PdfWriter, event: CashDistribution): void {
  w.titleBlock([`Team Members - ${event.eventName}`, `Generated ${formatDateTime12()}`]);

  drawEventDetails(w, event);

  w.summaryCards([{ label: "Team members", value: String(event.members.length) }]);

  w.heading("Team Members", false);

  w.table(
    [
      { header: "#", weight: 8 },
      { header: "Team Member", weight: 92 }
    ],
    event.members.map((member, index) => [
      String(index + 1),
      { text: member.memberName, bold: true }
    ]),
    { size: 9 }
  );
}
