import { quotedCsvCell, buildEventTeamListCsv } from "../cash/teamList";
import { fileSafe } from "./excel";
import { withCsvTitle } from "./export";
import { saveFileToDevice } from "./files";
import { savePdfDocument } from "./pdf";
import {
  drawCashDistributionReport,
  drawEventReceipt,
  drawEventTeamList,
  drawPaymentReceipt,
  drawTeamListReport
} from "./pdfDocuments";
import {
  buildCashDistributionReportHtml,
  buildEventReceiptHtml,
  buildEventTeamListHtml,
  buildPaymentReceiptHtml,
  buildTeamListReportHtml,
  eventReceiptReference,
  paymentReceiptReference
} from "./cashDocuments";
import {
  memberPaid,
  memberPending,
  memberStatus,
  statusLabel
} from "../cash/distributionMath";
import { formatTime12, today } from "../money/format";
import { showToast } from "../ui/toast";
import type {
  CashDistribution,
  DistributionMember,
  DistributionPayment
} from "../../types";

// File exports for the Cash Distribution screen: the CSV and PDF reports, the
// receipts and the team lists. They hold no screen state; each one is given
// the events to write and shows a toast if saving fails.

// CSV export
export async function exportCSV(source: CashDistribution[], label = "All events") {
  if (source.length === 0) {
    showToast("No cash distribution events to export for this selection.");
    return;
  }

  const headers = [
    "Event",
    "Event Date",
    "Expected Payment Date",
    "Location",
    "Client (Sender)",
    "In Time",
    "Out Time",
    "Team Member",
    "Allocated Amount",
    "Paid Amount",
    "Pending Amount",
    "Payment Date",
    "Payment Amount",
    "Payment Note",
    "Status"
  ];

  const rows: string[][] = [];

  source.forEach(event => {
    event.members.forEach(member => {
      const payments = member.payments || [];

      if (payments.length === 0) {
        rows.push([
          event.eventName,
          event.eventAttendedDate || "",
          event.expectedPaymentDate || "",
          event.location || "",
          event.clientName || "",
          formatTime12(event.inTime),
          formatTime12(event.outTime),
          member.memberName,
          String(member.allocatedAmount),
          "0",
          String(memberPending(member)),
          "",
          "0",
          "",
          statusLabel(memberStatus(member))
        ]);
      } else {
        // The member's totals go on the first row only, so a column adds up.
        payments.forEach((payment, index) => {
          const total = (amount: number) => (index === 0 ? String(amount) : "");

          rows.push([
            event.eventName,
            event.eventAttendedDate || "",
            event.expectedPaymentDate || "",
            event.location || "",
            event.clientName || "",
            formatTime12(event.inTime),
            formatTime12(event.outTime),
            member.memberName,
            total(member.allocatedAmount),
            total(memberPaid(member)),
            total(memberPending(member)),
            payment.paidDate || "",
            String(payment.amount),
            payment.referenceNote || "",
            statusLabel(memberStatus(member))
          ]);
        });
      }
    });
  });

  const csvContent = [headers, ...rows]
    .map(row => row.map(quotedCsvCell).join(","))
    .join("\n");

  const fileContent = "\uFEFF" + csvContent;
  const fileName = `Cash-Distribution-${fileSafe(label)}-${today()}.csv`;

  try {
    await saveFileToDevice(
      fileName,
      { text: withCsvTitle(fileContent, `Cash Distribution Report - ${label}`) },
      "text/csv;charset=utf-8"
    );
  } catch (error) {
    console.error("CSV export failed:", error);
    showToast("Unable to export CSV. Please try again.");
  }
}

// PDF export
export async function exportPDF(source: CashDistribution[], label = "All events") {
  if (source.length === 0) {
    showToast("No cash distribution events to export for this selection.");
    return;
  }

  try {
    await savePdfDocument(
      `Cash-Distribution-${fileSafe(label)}-${today()}.pdf`,
      "ledger",
      writer => drawCashDistributionReport(writer, source, label),
      () => buildCashDistributionReportHtml(source, label)
    );
  } catch (error) {
    console.error("PDF export failed:", error);
    showToast("Unable to create the PDF report. Please try again.");
  }
}

// Generate a standalone receipt for an individual team-member payment.
export async function exportPaymentReceipt(
  event: CashDistribution,
  member: DistributionMember,
  payment: DistributionPayment
) {
  const receiptReference = paymentReceiptReference(payment);

  try {
    await savePdfDocument(
      `Receipt-${fileSafe(event.eventName)}-${receiptReference}.pdf`,
      "receipt",
      writer => drawPaymentReceipt(writer, event, member, payment),
      () => buildPaymentReceiptHtml(event, member, payment)
    );
  } catch (error) {
    console.error("Payment receipt export failed:", error);
    showToast("Unable to create the payment receipt. Please try again.");
  }
}

// Generate a complete receipt for an entire event.
export async function exportEventReceipt(event: CashDistribution) {
  const receiptReference = eventReceiptReference(event);

  try {
    await savePdfDocument(
      `Event-Receipt-${fileSafe(event.eventName)}-${receiptReference}.pdf`,
      "ledger",
      writer => drawEventReceipt(writer, event),
      () => buildEventReceiptHtml(event)
    );
  } catch (error) {
    console.error("Event receipt export failed:", error);
    showToast("Unable to create the event receipt. Please try again.");
  }
}

// Team list for everything in the Export card's selection: one row per person.
export async function exportTeamListPdf(
  source: CashDistribution[],
  label: string,
  includeAmounts: boolean
) {
  try {
    await savePdfDocument(
      `Team-List-${fileSafe(label)}-${today()}.pdf`,
      "ledger",
      writer => drawTeamListReport(writer, source, label, includeAmounts),
      () => buildTeamListReportHtml(source, label, includeAmounts)
    );
  } catch (error) {
    console.error("Team list PDF export failed:", error);
    showToast("Unable to create the team list PDF. Please try again.");
  }
}

export async function exportTeamListCsv(
  source: CashDistribution[],
  label: string,
  includeAmounts: boolean
) {
  try {
    await saveFileToDevice(
      `Team-List-${fileSafe(label)}-${today()}.csv`,
      {
        text: withCsvTitle(
          buildEventTeamListCsv(source, includeAmounts),
          `Team List - ${label}`
        )
      },
      "text/csv;charset=utf-8"
    );
  } catch (error) {
    console.error("Team list CSV export failed:", error);
    showToast("Unable to export CSV. Please try again.");
  }
}

// Export just the list of team members for one event.
export async function exportEventTeamList(event: CashDistribution) {
  if (event.members.length === 0) {
    showToast("This event has no team members to export.");
    return;
  }

  try {
    await savePdfDocument(
      `Team-List-${fileSafe(event.eventName)}-${event.eventAttendedDate || today()}.pdf`,
      "ledger",
      writer => drawEventTeamList(writer, event),
      () => buildEventTeamListHtml(event)
    );
  } catch (error) {
    console.error("Team list export failed:", error);
    showToast("Unable to create the team list PDF. Please try again.");
  }
}
