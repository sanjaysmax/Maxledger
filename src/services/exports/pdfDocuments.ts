/**
 * Text-PDF versions of the MaxLedger reports and receipts. These draw the same
 * content as the HTML builders (report.ts, cashDocuments.ts) with PdfWriter.
 */
import type { CashDistribution } from "../../types";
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
import { formatDate, formatDateTime12, formatTime12, moneyFixed } from "../money/format";
import { addMoney, sumMoney } from "../money/money";
import { PdfWriter, type PdfColors } from "./pdfWriter";
import type { PdfSurface } from "./pdfSurface";
import { eventTimesLabel, paymentHistoryLines } from "../cash/cashDocuments";
import { THEMES, type ReportTheme } from "./reportTemplate";
import { drawBarChart } from "./pdfCharts";

export { drawLedgerReport, type LedgerReportOptions } from "./pdfLedgerReport";
export {
  drawEventReceipt,
  drawEventTeamList,
  drawPaymentReceipt,
  drawTeamListReport
} from "./pdfReceipts";

export type PdfDocument = (writer: PdfWriter) => void;

/** Colors for a theme, taken from the same table the HTML template uses. */
export function themeColors(theme: ReportTheme): PdfColors {
  const t = THEMES[theme];

  return {
    ink: t["--ink"],
    muted: t["--muted"],
    line: t["--line"],
    rowLine: t["--row-line"],
    thBg: t["--th-bg"],
    thInk: t["--th-ink"],
    accent: t["--accent"],
    statBg: t["--stat-bg"],
    footer: t["--footer"],
    income: "#0f7a46",
    expense: "#b53b3b"
  };
}

export function createWriter(surface: PdfSurface, theme: ReportTheme): PdfWriter {
  return new PdfWriter(surface, themeColors(theme));
}

/* ---------- Cash distribution ---------- */

const OVERVIEW_COLUMNS = [
  { header: "Event", weight: 18 },
  { header: "Date", weight: 11 },
  { header: "Expected", weight: 11 },
  { header: "In", weight: 7 },
  { header: "Out", weight: 7 },
  { header: "Allocated", weight: 12, align: "right" as const },
  { header: "Paid", weight: 11, align: "right" as const },
  { header: "Pending", weight: 12, align: "right" as const },
  { header: "Status", weight: 11 }
];

const MEMBER_COLUMNS = [
  { header: "Team Member", weight: 19 },
  { header: "Allocated", weight: 13, align: "right" as const },
  { header: "Paid", weight: 13, align: "right" as const },
  { header: "Pending", weight: 13, align: "right" as const },
  { header: "Payment History", weight: 30 },
  { header: "Status", weight: 12 }
];

const STATUS_COLORS = {
  paid: "#0f7a46",
  partial: "#b7791f",
  unpaid: "#b53b3b",
  all: "#5b6475"
} as const;

export function drawCashDistributionReport(
  w: PdfWriter,
  source: CashDistribution[],
  label: string
): void {
  const totals = {
    allocated: sumMoney(source.map(eventAllocated)),
    paid: sumMoney(source.map(eventPaid)),
    pending: sumMoney(source.map(eventPending))
  };

  w.titleBlock([
    `Cash Distribution Report - ${label}`,
    `Generated ${formatDateTime12()}`
  ]);

  w.summaryCards(
    [
      { label: "Events", value: String(source.length) },
      { label: "Total allocated", value: moneyFixed(totals.allocated) },
      { label: "Total paid", value: moneyFixed(totals.paid), tone: "income" },
      { label: "Total pending", value: moneyFixed(totals.pending), tone: "expense" }
    ],
    4
  );

  w.paragraph(
    "Allocated is the amount set aside for each team member at an event. Paid is what has been recorded as paid out; pending is the difference.",
    w.colors.muted,
    8
  );

  if (source.length >= 2 && w.canDrawShapes) {
    const ranked = [...source]
      .sort((a, b) => eventAllocated(b) - eventAllocated(a))
      .slice(0, 8);
    drawBarChart(
      w,
      "Event distribution: paid vs pending",
      ranked.map(event => event.eventName),
      [
        { name: "Paid", color: w.colors.income, values: ranked.map(eventPaid) },
        { name: "Pending", color: "#b7791f", values: ranked.map(eventPending) }
      ],
      source.length > ranked.length
        ? `Top ${ranked.length} of ${source.length} events by allocated amount`
        : undefined
    );
    w.space(3);
  }

  const people = new Map<
    string,
    { name: string; events: number; allocated: number; paid: number; pending: number }
  >();
  for (const event of source) {
    for (const member of event.members) {
      const key = member.teamMemberId || member.memberName;
      const row = people.get(key) ?? {
        name: member.memberName,
        events: 0,
        allocated: 0,
        paid: 0,
        pending: 0
      };
      row.events += 1;
      row.allocated = addMoney(row.allocated, member.allocatedAmount);
      row.paid = addMoney(row.paid, memberPaid(member));
      row.pending = addMoney(row.pending, memberPending(member));
      people.set(key, row);
    }
  }

  if (source.length > 1 && people.size > 0) {
    w.heading("Team member summary", false);
    w.table(
      [
        { header: "Team member", weight: 28 },
        { header: "Events", weight: 10, align: "right" },
        { header: "Allocated", weight: 20, align: "right" },
        { header: "Paid", weight: 20, align: "right" },
        { header: "Pending", weight: 20, align: "right" }
      ],
      [...people.values()]
        .sort((a, b) => b.pending - a.pending || a.name.localeCompare(b.name))
        .map(row => [
          { text: row.name, bold: true },
          String(row.events),
          moneyFixed(row.allocated),
          { text: moneyFixed(row.paid), color: w.colors.income },
          {
            text: moneyFixed(row.pending),
            bold: row.pending > 0,
            color: row.pending > 0 ? w.colors.expense : undefined
          }
        ]),
      { size: 8.5 }
    );
  }

  // A quick overview first, so the whole period reads at a glance.
  if (source.length > 1) {
    w.heading(`Events overview (${source.length})`, false);

    w.table(
      OVERVIEW_COLUMNS,
      source.map(event => {
        const status = eventStatus(event);

        return [
          { text: event.eventName, bold: true },
          formatDate(event.eventAttendedDate),
          event.expectedPaymentDate ? formatDate(event.expectedPaymentDate) : "-",
          formatTime12(event.inTime) || "-",
          formatTime12(event.outTime) || "-",
          moneyFixed(eventAllocated(event)),
          moneyFixed(eventPaid(event)),
          moneyFixed(eventPending(event)),
          { text: statusLabel(status), bold: true, color: STATUS_COLORS[status] }
        ];
      }),
      { size: 8 }
    );

    w.heading("Event details", false);
  }

  for (const event of source) {
    w.eventBand({
      title: event.eventName,
      meta: [
        formatDate(event.eventAttendedDate),
        event.expectedPaymentDate
          ? `Expected ${formatDate(event.expectedPaymentDate)}`
          : "",
        event.category,
        event.clientName ? `Client ${event.clientName}` : "",
        event.location
      ]
        .filter(Boolean)
        .join(" - "),
      times: eventTimesLabel(event),
      total: `Allocated ${moneyFixed(eventAllocated(event))}`,
      paid: moneyFixed(eventPaid(event)),
      pending: moneyFixed(eventPending(event))
    });

    w.table(
      MEMBER_COLUMNS,
      event.members.length
        ? event.members.map(member => {
            const history = paymentHistoryLines(member);
            const status = memberStatus(member);

            return [
              { text: member.memberName, bold: true },
              moneyFixed(member.allocatedAmount),
              moneyFixed(memberPaid(member)),
              moneyFixed(memberPending(member)),
              {
                text: history.length ? history.join("\n") : "No payment recorded",
                color: w.colors.muted
              },
              { text: statusLabel(status), bold: true, color: STATUS_COLORS[status] }
            ];
          })
        : [["No team members", "", "", "", "", ""]],
      { size: 8 }
    );
  }

  w.footer(["Generated by MaxLedger"]);
}
