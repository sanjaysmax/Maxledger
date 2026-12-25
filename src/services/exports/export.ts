import type { Category, PendingPayment, Transaction } from "../../types";
import { categoryPlace } from "../categories/categoryTree";
import {
  PENDING_STATUS_LABELS,
  pendingStatusKey,
  receivedTotal,
  remainingAmount
} from "../pending/pendingMath";
import { saveFileToDevice } from "./files";
import { localToday } from "../pending/pendingMath";
import { showError, showToast } from "../ui/toast";
import { formatDateTime12, formatTime12 } from "../money/format";
import { clientCell, type ClientLabels } from "../home/transactionClients";

type CsvCell = string | number | null | undefined;

/** "income" becomes "Income". */
function capitalise(value: string): string {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : "";
}

/**
 * One CSV field. Numbers are written plainly with two decimals so Excel and
 * Google Sheets read them as numbers. Text is quoted only when it has to be,
 * and text that starts like a formula (= + - @, or a tab or carriage return)
 * gets a leading apostrophe so a spreadsheet never runs it.
 */
function csvCell(value: CsvCell): string {
  if (value === null || value === undefined || value === "") return "";
  if (typeof value === "number") return Number.isFinite(value) ? value.toFixed(2) : "";

  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;

  return /[",\r\n]|^\s|\s$/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Header row and data rows as one CSV string (CRLF lines, UTF-8 BOM for Excel). */
function buildCsv(headers: string[], rows: CsvCell[][]): string {
  const lines = [headers, ...rows].map(row => row.map(csvCell).join(","));

  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}

/** Puts the report title and generated time above the table, like the PDF cover. */
export function withCsvTitle(csv: string, title: string): string {
  const lines = [title, `MaxLedger - Generated ${formatDateTime12()}`].map(csvCell);

  return `\uFEFF${lines.join("\r\n")}\r\n\r\n${csv.replace(/^\uFEFF/, "")}`;
}

/**
 * The transactions CSV as text. Category is the main category and Sub Category
 * the sub category (empty when there is none). Pass the category list so an
 * entry filed under a sub category shows both.
 */
export function buildTransactionsCsv(
  transactions: Transaction[],
  categories: readonly Category[] = [],
  clients?: ClientLabels
): string {
  const headers = [
    "Date",
    "Title",
    "Type",
    "Category",
    "Sub Category",
    "Amount",
    "Event Attended Date",
    "Payment Date",
    "Notes",
    ...(clients ? ["Client"] : [])
  ];

  const rows = transactions.map(transaction => {
    const place = categoryPlace(categories, transaction);

    return [
      transaction.date,
      transaction.title,
      capitalise(transaction.type),
      place.main,
      place.sub,
      transaction.amount,
      transaction.eventAttendedDate || "",
      transaction.paymentDate || "",
      transaction.notes || "",
      ...(clients ? [clientCell(clients, transaction.id)] : [])
    ];
  });

  return buildCsv(headers, rows);
}

export async function exportTransactionsCSV(
  transactions: Transaction[],
  categories: readonly Category[] = [],
  clients?: ClientLabels
): Promise<void> {
  if (!transactions.length) {
    showToast("No transactions available to export.");
    return;
  }

  try {
    await saveFileToDevice(
      `Transactions-${localToday()}.csv`,
      {
        text: withCsvTitle(
          buildTransactionsCsv(transactions, categories, clients),
          "Transactions"
        )
      },
      "text/csv;charset=utf-8"
    );
  } catch (error) {
    console.error("CSV export failed:", error);
    showError("Unable to export CSV. Please try again.");
  }
}

/** Pending payments as a CSV file, one row per payment, with the income category. */
export async function exportPendingPaymentsCSV(
  payments: PendingPayment[]
): Promise<void> {
  if (!payments.length) {
    showToast("No pending payments available to export.");
    return;
  }

  try {
    const headers = [
      "Customer",
      "Category",
      "Expected Amount",
      "Received",
      "Remaining",
      "Expected Date",
      "Event Attended Date",
      "Location",
      "Client (Sender)",
      "In Time",
      "Out Time",
      "Status",
      "Notes"
    ];

    const rows = payments.map(payment => [
      payment.customerName?.trim() || "",
      payment.category || "Pending payment",
      payment.expectedAmount,
      receivedTotal(payment),
      payment.status === "cancelled" ? 0 : remainingAmount(payment),
      payment.expectedDate || "",
      payment.eventAttendedDate || "",
      payment.location || "",
      payment.clientName || "",
      formatTime12(payment.inTime),
      formatTime12(payment.outTime),
      PENDING_STATUS_LABELS[pendingStatusKey(payment)],
      payment.notes || ""
    ]);

    await saveFileToDevice(
      `Pending-Payments-${localToday()}.csv`,
      { text: withCsvTitle(buildCsv(headers, rows), "Pending Payments") },
      "text/csv;charset=utf-8"
    );
  } catch (error) {
    console.error("Pending payments CSV export failed:", error);
    showError("Unable to export CSV. Please try again.");
  }
}
