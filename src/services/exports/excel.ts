import type {
  AppData,
  Budget,
  CashDistribution,
  Category,
  PendingPayment,
  Transaction
} from "../../types";
import { budgetSpentInMonth } from "../categories/budgetView";
import { otherSheets } from "./excelOther";
import { categoryPlace, rollUpByMain } from "../categories/categoryTree";
import { saveFileToDevice } from "./files";
import { formatDateTime12, formatTime12, today } from "../money/format";
import { addMoney, round2, subMoney, sumMoney } from "../money/money";
import { buildTeamList, eventTeamHeaders, eventTeamRows } from "../cash/teamList";
import { buildXlsx, type SheetDefinition } from "./xlsx";
import { showToast } from "../ui/toast";
import { clientCell, type ClientLabels } from "../home/transactionClients";
import { cashDistributionSheets } from "./excelCash";

export { cashDistributionSheets };

/* ------------------------------------------------------------------ */
/* Saving / sharing                                                    */
/* ------------------------------------------------------------------ */

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x2000;

  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }

  return btoa(binary);
}

/**
 * Turns a label such as "Mar 2026 / Events" into "Mar-2026-Events". Letters
 * and digits of any language are kept, so two clients with names in Hindi or
 * Tamil do not both become "Report" and overwrite each other.
 */
export function fileSafe(label: string): string {
  return (
    [...label.replace(/[^\p{L}\p{N}\p{M}]+/gu, "-").replace(/^-+|-+$/g, "")]
      .slice(0, 50)
      .join("")
      .replace(/-+$/g, "") || "Report"
  );
}

/**
 * Builds an .xlsx workbook and hands it to the Android share sheet
 * (or downloads it in a browser).
 */
export async function saveWorkbook(
  baseName: string,
  sheets: SheetDefinition[]
): Promise<void> {
  const fileName = `${baseName}-${today()}.xlsx`;

  try {
    const bytes = buildXlsx(sheets);

    await saveFileToDevice(fileName, { base64: toBase64(bytes) }, XLSX_MIME);
  } catch (error) {
    // A cancelled share sheet should not look like a failure.
    const message = error instanceof Error ? error.message : String(error);

    if (/cancel/i.test(message)) return;

    console.error("Excel export failed:", error);
    showToast("Unable to export Excel file. Please try again.");
  }
}

/* ------------------------------------------------------------------ */
/* Shared helpers                                                      */
/* ------------------------------------------------------------------ */

const sum = sumMoney;

/* ------------------------------------------------------------------ */
/* Transactions & financial reports                                    */
/* ------------------------------------------------------------------ */

/**
 * Category is the main category and Sub Category the sub category. Pass the
 * category list so an entry filed under a sub category shows both.
 */
export function transactionsSheet(
  transactions: Transaction[],
  name = "Transactions",
  categories: readonly Category[] = [],
  clients?: ClientLabels
): SheetDefinition {
  const sorted = [...transactions].sort(
    (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt
  );

  return {
    name,
    headers: [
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
    ],
    rows: sorted.map(item => {
      const place = categoryPlace(categories, item);

      return [
        item.date,
        item.title,
        item.type === "income" ? "Income" : "Expense",
        place.main,
        place.sub,
        item.amount,
        item.eventAttendedDate || "",
        item.paymentDate || "",
        item.notes || "",
        ...(clients ? [clientCell(clients, item.id)] : [])
      ];
    }),
    moneyColumns: [5],
    dateColumns: [0, 6, 7]
  };
}

export function financialReportSheets(
  transactions: Transaction[],
  label: string,
  categories: readonly Category[] = [],
  clients?: ClientLabels
): SheetDefinition[] {
  const income = sum(
    transactions.filter(item => item.type === "income").map(item => item.amount)
  );

  const expenses = sum(
    transactions.filter(item => item.type === "expense").map(item => item.amount)
  );

  const summary: SheetDefinition = {
    name: "Summary",
    headers: [
      "Period",
      "Generated",
      "Transactions",
      "Total Income",
      "Total Expenses",
      "Net Balance",
      "Savings Rate %"
    ],
    rows: [
      [
        label,
        formatDateTime12(),
        transactions.length,
        income,
        expenses,
        subMoney(income, expenses),
        income > 0 ? round2(((income - expenses) / income) * 100) : 0
      ]
    ],
    moneyColumns: [3, 4, 5]
  };

  const monthly: Record<string, { income: number; expenses: number }> = {};

  transactions.forEach(item => {
    const month = item.date.slice(0, 7);
    monthly[month] = monthly[month] || { income: 0, expenses: 0 };

    if (item.type === "income")
      monthly[month].income = addMoney(monthly[month].income, item.amount);
    else monthly[month].expenses = addMoney(monthly[month].expenses, item.amount);
  });

  const monthlyRows = Object.entries(monthly)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([month, values]) => [
      month,
      round2(values.income),
      round2(values.expenses),
      subMoney(values.income, values.expenses)
    ]);

  const monthlySheet: SheetDefinition = {
    name: "Monthly",
    headers: ["Month", "Income", "Expenses", "Net"],
    rows: monthlyRows.length
      ? [...monthlyRows, ["Total", income, expenses, subMoney(income, expenses)]]
      : [],
    moneyColumns: [1, 2, 3],
    totalsRow: monthlyRows.length > 0
  };

  // One row per main category. A sub category's amount is inside its main's.
  const groups = rollUpByMain(categories, transactions, item => item.amount);
  const typeTotals = { Income: income, Expense: expenses };
  const typeName = (type: string) => (type === "income" ? "Income" : "Expense");

  const categorySheet: SheetDefinition = {
    name: "Categories",
    headers: ["Category", "Type", "Total", "Transactions", "Share of Type %"],
    rows: groups
      .map(group => ({ ...group, typeLabel: typeName(group.type) }))
      .sort((a, b) => a.typeLabel.localeCompare(b.typeLabel) || b.total - a.total)
      .map(group => {
        const base = typeTotals[group.typeLabel as "Income" | "Expense"];

        return [
          group.main,
          group.typeLabel,
          round2(group.total),
          group.count,
          base > 0 ? round2((group.total / base) * 100) : 0
        ];
      }),
    moneyColumns: [2]
  };

  // The sub categories inside each main, only for mains that have any.
  const subRows = groups
    .filter(group => group.subs.length > 0)
    .map(group => ({ ...group, typeLabel: typeName(group.type) }))
    .sort(
      (a, b) => a.typeLabel.localeCompare(b.typeLabel) || a.main.localeCompare(b.main)
    )
    .flatMap(group =>
      group.subs.map(sub => [
        group.main,
        sub.name,
        group.typeLabel,
        round2(sub.total),
        sub.count,
        group.total > 0 ? round2((sub.total / group.total) * 100) : 0
      ])
    );

  const subCategorySheet: SheetDefinition[] = subRows.length
    ? [
        {
          name: "Sub Categories",
          headers: [
            "Category",
            "Sub Category",
            "Type",
            "Total",
            "Transactions",
            "Share of Category %"
          ],
          rows: subRows,
          moneyColumns: [3]
        }
      ]
    : [];

  return [
    summary,
    monthlySheet,
    categorySheet,
    ...subCategorySheet,
    transactionsSheet(transactions, "Transactions", categories, clients)
  ];
}

/* ------------------------------------------------------------------ */
/* Pending payments                                                    */
/* ------------------------------------------------------------------ */

function pendingStatus(payment: PendingPayment): string {
  const received = sum(payment.receipts.map(receipt => receipt.amount));
  const remaining = Math.max(0, subMoney(payment.expectedAmount, received));

  if (payment.status === "cancelled") return "Cancelled";
  if (remaining === 0) return "Paid";
  if (received > 0) return "Partially paid";
  if (payment.expectedDate && payment.expectedDate < today()) {
    return "Overdue";
  }

  return "Pending";
}

export function pendingPaymentSheets(payments: PendingPayment[]): SheetDefinition[] {
  // Payments without an expected date are listed last.
  const sorted = [...payments].sort((a, b) =>
    (a.expectedDate || "9999-12-31").localeCompare(b.expectedDate || "9999-12-31")
  );

  return [
    {
      name: "Pending Payments",
      headers: [
        "Name",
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
      ],
      rows: sorted.map(payment => {
        const received = sum(payment.receipts.map(item => item.amount));

        return [
          payment.customerName?.trim() || "",
          payment.category || "Pending payment",
          payment.expectedAmount,
          received,
          payment.status === "cancelled"
            ? 0
            : Math.max(0, subMoney(payment.expectedAmount, received)),
          payment.expectedDate,
          payment.eventAttendedDate || "",
          payment.location || "",
          payment.clientName || "",
          formatTime12(payment.inTime),
          formatTime12(payment.outTime),
          pendingStatus(payment),
          payment.notes || ""
        ];
      }),
      moneyColumns: [2, 3, 4],
      dateColumns: [5, 6]
    },
    {
      name: "Receipts",
      headers: ["Name", "Category", "Received Date", "Amount", "Method", "Notes"],
      rows: sorted.flatMap(payment =>
        payment.receipts.map(receipt => [
          payment.customerName?.trim() || "",
          payment.category || "Pending payment",
          receipt.receivedDate,
          receipt.amount,
          receipt.method,
          receipt.notes || ""
        ])
      ),
      moneyColumns: [3],
      dateColumns: [2]
    }
  ];
}

/* ------------------------------------------------------------------ */
/* Budgets                                                             */
/* ------------------------------------------------------------------ */

export function budgetsSheet(
  budgets: Budget[],
  transactions: Transaction[],
  categories: Category[]
): SheetDefinition {
  const rows = [...budgets]
    .sort(
      (a, b) =>
        (b.month || "").localeCompare(a.month || "") ||
        a.category.localeCompare(b.category)
    )
    .map(budget => {
      const spent = budgetSpentInMonth(
        categories,
        transactions,
        budget.month,
        budget.category
      );

      return [
        budget.month,
        budget.category === "Overall" ? "Overall budget" : budget.category,
        budget.amount,
        spent,
        subMoney(budget.amount, spent),
        budget.amount > 0 ? round2((spent / budget.amount) * 100) : 0
      ];
    });

  return {
    name: "Budgets",
    headers: ["Month", "Category", "Budget", "Spent", "Remaining", "Used %"],
    rows,
    moneyColumns: [2, 3, 4]
  };
}

/* ------------------------------------------------------------------ */
/* Everything                                                          */
/* ------------------------------------------------------------------ */

export function fullDataSheets(data: AppData): SheetDefinition[] {
  return [
    transactionsSheet(data.transactions, "Transactions", data.categories),
    ...pendingPaymentSheets(data.pendingPayments),
    budgetsSheet(data.budgets || [], data.transactions, data.categories),
    {
      name: "Categories",
      headers: ["Category", "Type", "Main Category"],
      rows: data.categories.map(category => [
        category.name,
        category.type === "income" ? "Income" : "Expense",
        data.categories.find(item => item.id === category.parentId)?.name ?? ""
      ])
    },
    ...cashDistributionSheets(data.cashDistributions || [], "All events")
      .filter(sheet => sheet.name !== "Summary")
      .map(sheet => ({ ...sheet, name: `Cash - ${sheet.name}` })),
    {
      name: "Team Members",
      headers: ["Name"],
      rows: (data.teamMembers || []).map(member => [member.name])
    },
    ...otherSheets(data)
  ];
}

/* ------------------------------------------------------------------ */
/* One-call export helpers used by the UI                              */
/* ------------------------------------------------------------------ */

export function exportFinancialReportExcel(
  transactions: Transaction[],
  label: string,
  categories: readonly Category[] = [],
  clients?: ClientLabels
): Promise<void> {
  return saveWorkbook(
    `Report-${fileSafe(label)}`,
    financialReportSheets(transactions, label, categories, clients)
  );
}

export function exportPendingPaymentsExcel(payments: PendingPayment[]): Promise<void> {
  if (!payments.length) {
    showToast("No pending payments available to export.");
    return Promise.resolve();
  }

  return saveWorkbook("Pending-Payments", pendingPaymentSheets(payments));
}

export function exportBudgetsExcel(
  budgets: Budget[],
  transactions: Transaction[],
  categories: Category[]
): Promise<void> {
  if (!budgets.length) {
    showToast("No budgets available to export.");
    return Promise.resolve();
  }

  return saveWorkbook("Budgets", [budgetsSheet(budgets, transactions, categories)]);
}

export function exportCashDistributionExcel(
  events: CashDistribution[],
  label: string
): Promise<void> {
  if (!events.length) {
    showToast("No cash distribution events to export for this selection.");
    return Promise.resolve();
  }

  return saveWorkbook(
    `Cash-Distribution-${fileSafe(label)}`,
    cashDistributionSheets(events, label)
  );
}

/** One sheet: each chosen event with its details and the people on it, with amounts when asked. */
export function teamListSheets(
  events: CashDistribution[],
  includeAmounts: boolean
): SheetDefinition[] {
  return [
    {
      name: "Team List",
      headers: eventTeamHeaders(includeAmounts),
      rows: eventTeamRows(events, includeAmounts),
      moneyColumns: includeAmounts ? [8, 9, 10] : undefined
    }
  ];
}

export function exportTeamListExcel(
  events: CashDistribution[],
  label: string,
  includeAmounts: boolean
): Promise<void> {
  if (!buildTeamList(events).length) {
    showToast("No team members to export for this selection.");
    return Promise.resolve();
  }

  return saveWorkbook(
    `Team-List-${fileSafe(label)}`,
    teamListSheets(events, includeAmounts)
  );
}

export function exportFullDataExcel(data: AppData): Promise<void> {
  return saveWorkbook("All-Data", fullDataSheets(data));
}
