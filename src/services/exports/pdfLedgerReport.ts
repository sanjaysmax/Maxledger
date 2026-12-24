import type { Category, AppData, PendingPayment } from "../../types";
import { formatDate, moneyFixed } from "../money/format";
import type { PdfWriter } from "./pdfWriter";
import {
  PENDING_STATUS_LABELS,
  receivedTotal,
  remainingAmount,
  type PendingStatusKey
} from "../pending/pendingMath";
import {
  pendingEmptyText,
  pendingIntro,
  pendingOutsideNote,
  summarizePending,
  type SummaryRange
} from "../pending/pendingSummary";
import { localToday } from "../pending/pendingMath";
import { drawBarChart, drawDonutChart, drawLineChart, drawRankedBars } from "./pdfCharts";
import {
  buildLedgerModel,
  categoryCell,
  monthLabel,
  noteText,
  type CategoryRow,
  type TypeStats
} from "./reportModel";
import { clientCell, type ClientLabels } from "../home/transactionClients";

/* ---------- Ledger report ---------- */

export interface LedgerReportOptions {
  subtitles: string[];
  transactions: AppData["transactions"];
  netLabel: string;
  includeMonthly: boolean;
  /** When given, the report shows what is still waiting to be collected. */
  pendingPayments?: PendingPayment[];
  /** When given, only pending payments with an event date in it are shown. */
  pendingRange?: SummaryRange;
  /** When given, entries are listed under their main category with their sub category. */
  categories?: Category[];
  /** When given, the details table gets a Client column. */
  clients?: ClientLabels;
}

/** Customer name over the income category, or just the category when there is no name. */
function pendingLabel(item: PendingPayment): string {
  const category = item.category || "Pending payment";
  const name = item.customerName?.trim();
  return name && name !== category ? `${name}\n${category}` : category;
}

const PENDING_COLORS: Partial<Record<PendingStatusKey, string>> = {
  overdue: "#b53b3b",
  partially_paid: "#b7791f"
};

function drawAnalysis(
  w: PdfWriter,
  title: string,
  noun: string,
  stats: TypeStats,
  rows: CategoryRow[],
  color: string
): void {
  w.heading(title);

  w.summaryCards(
    [
      {
        label: `Total ${noun}`,
        value: moneyFixed(stats.total),
        tone: noun === "income" ? "income" : "expense"
      },
      { label: "Entries", value: String(stats.count) },
      { label: `Average ${noun}`, value: moneyFixed(stats.average) }
    ],
    3
  );

  if (stats.highest) {
    w.paragraph(
      `Highest ${noun === "expenses" ? "expense" : noun}: ${moneyFixed(stats.highest.amount)} - ${stats.highest.title} ` +
        `(${stats.highest.category}, ${formatDate(stats.highest.date)})`,
      w.colors.ink,
      9
    );
  }

  w.table(
    [
      { header: "Category", weight: 40 },
      { header: "Entries", weight: 14, align: "right" },
      { header: "Amount", weight: 28, align: "right" },
      { header: "Share", weight: 18, align: "right" }
    ],
    // A main category row, then its sub categories indented under it.
    rows.flatMap(row => [
      [
        { text: row.category, bold: true },
        String(row.count),
        { text: moneyFixed(row.total), color },
        `${row.share.toFixed(1)}%`
      ],
      ...(row.subs ?? []).map(sub => [
        `    ${sub.name}`,
        String(sub.count),
        moneyFixed(sub.total),
        `${sub.share.toFixed(1)}%`
      ])
    ]),
    { size: 8.5 }
  );

  const slices = rows.map(row => ({ label: row.category, value: row.total }));

  if (w.canDrawShapes && rows.length >= 2) {
    w.space(2);
    if (noun === "income")
      drawRankedBars(w, "Income by category", slices, color, moneyFixed);
    else drawDonutChart(w, "Expense distribution by category", slices, moneyFixed);
  }
}

export function drawLedgerReport(
  w: PdfWriter,
  {
    subtitles,
    transactions,
    includeMonthly,
    pendingPayments,
    pendingRange,
    categories,
    clients
  }: LedgerReportOptions
): void {
  const model = buildLedgerModel(transactions, categories);
  const sorted = model.transactions;

  w.titleBlock(subtitles);

  const pending = pendingPayments
    ? summarizePending(pendingPayments, localToday(), pendingRange)
    : null;

  w.summaryCards(
    [
      { label: "Total income", value: moneyFixed(model.income.total), tone: "income" },
      {
        label: "Total expenses",
        value: moneyFixed(model.expense.total),
        tone: "expense"
      },
      {
        label: "Net cash flow",
        value: moneyFixed(model.net),
        tone: model.net < 0 ? "expense" : "income"
      },
      { label: "Transactions", value: String(model.count) },
      { label: "Average transaction", value: moneyFixed(model.average) },
      {
        label: "Highest transaction",
        value: moneyFixed(model.highest ? Math.abs(model.highest.amount) : 0)
      },
      { label: "Savings rate", value: `${model.savingsRate.toFixed(1)}%` },
      ...(pending
        ? [
            { label: "Pending to collect", value: moneyFixed(pending.outstanding) },
            {
              label: "Overdue",
              value: moneyFixed(pending.overdueAmount),
              tone: pending.overdueAmount > 0 ? ("expense" as const) : undefined
            }
          ]
        : [])
    ],
    3
  );

  w.paragraph(
    "Figures cover actual recorded income and expenses in this period only. Pending payments are expected money and are not counted as income. " +
      "MaxLedger does not track an opening or closing balance, so none is shown.",
    w.colors.muted,
    8
  );

  const trend = model.trend;

  if (trend && w.canDrawShapes) {
    const unit = trend.granularity;
    const labels = trend.points.map(p => p.label);
    const positive = trend.points.filter(p => p.net > 0).length;
    const negative = trend.points.filter(p => p.net < 0).length;
    const note = trend.truncated
      ? `Latest ${trend.points.length} ${unit}s shown`
      : undefined;

    w.heading("Cash-Flow Analysis");
    w.paragraph(
      `Positive cash-flow ${unit}s: ${positive}. Negative cash-flow ${unit}s: ${negative}. ` +
        `Net cash flow for the period: ${moneyFixed(model.net)}.`,
      w.colors.ink,
      9
    );
    drawBarChart(
      w,
      `Income vs expenses by ${unit}`,
      labels,
      [
        {
          name: "Income",
          color: w.colors.income,
          values: trend.points.map(p => p.income)
        },
        {
          name: "Expenses",
          color: w.colors.expense,
          values: trend.points.map(p => p.expenses)
        }
      ],
      note
    );
    w.space(3);
    drawLineChart(
      w,
      `Net cash flow by ${unit}`,
      labels,
      trend.points.map(p => p.net),
      "#0e8a56",
      note
    );
    w.space(2);
  }

  if (model.income.count > 0) {
    drawAnalysis(
      w,
      "Income Analysis",
      "income",
      model.income,
      model.incomeCategories,
      w.colors.income
    );
  }

  if (model.expense.count > 0) {
    drawAnalysis(
      w,
      "Expense Analysis",
      "expenses",
      model.expense,
      model.expenseCategories,
      w.colors.expense
    );
  }

  if (includeMonthly) {
    w.heading("Monthly Summary");

    if (model.months.length === 0) {
      w.paragraph("No monthly data available.");
    } else {
      w.paragraph(
        `${model.positiveMonths} month(s) with positive cash flow, ${model.negativeMonths} with negative cash flow.`,
        w.colors.muted,
        9
      );

      w.table(
        [
          { header: "Month", weight: 22 },
          { header: "Income", weight: 26, align: "right" },
          { header: "Expenses", weight: 26, align: "right" },
          { header: "Net", weight: 26, align: "right" }
        ],
        [...model.months].reverse().map(m => [
          monthLabel(m.month),
          { text: moneyFixed(m.income), color: w.colors.income },
          { text: moneyFixed(m.expenses), color: w.colors.expense },
          {
            text: moneyFixed(m.net),
            bold: true,
            color: m.net < 0 ? w.colors.expense : w.colors.income
          }
        ])
      );
    }
  }

  if (pending) {
    w.heading("Pending Payments");

    if (pending.open.length === 0) {
      w.paragraph(pendingEmptyText(pending, Boolean(pendingRange)));
    } else {
      w.paragraph(pendingIntro(pending, Boolean(pendingRange)), w.colors.muted, 9);

      w.table(
        [
          { header: "Customer / Category", weight: 21 },
          { header: "Event date", weight: 13 },
          { header: "Expected on", weight: 13 },
          { header: "Expected", weight: 14, align: "right" },
          { header: "Received", weight: 13, align: "right" },
          { header: "Remaining", weight: 14, align: "right" },
          { header: "Status", weight: 12 }
        ],
        pending.open.map(item => {
          const status = pending.statusOf(item);

          return [
            { text: pendingLabel(item), bold: true },
            item.eventAttendedDate ? formatDate(item.eventAttendedDate) : "—",
            item.expectedDate ? formatDate(item.expectedDate) : "—",
            moneyFixed(item.expectedAmount),
            { text: moneyFixed(receivedTotal(item)), color: w.colors.income },
            { text: moneyFixed(remainingAmount(item)), bold: true },
            {
              text: PENDING_STATUS_LABELS[status],
              bold: true,
              color: PENDING_COLORS[status]
            }
          ];
        }),
        { size: 8 }
      );
    }

    if (pendingRange && pending.outsideCount > 0) {
      w.paragraph(pendingOutsideNote(pending), w.colors.muted, 9);
    }
  }

  w.heading("Transaction Details");

  if (sorted.length === 0) {
    w.paragraph("No transactions recorded.");
  } else {
    w.table(
      [
        { header: "Date", weight: 13 },
        { header: "Description", weight: clients ? 19 : 25 },
        ...(clients ? [{ header: "Client", weight: 14 }] : []),
        { header: "Category", weight: 15 },
        { header: "Type", weight: 8 },
        { header: "Amount", weight: 15, align: "right" as const },
        { header: "Notes", weight: clients ? 16 : 24 }
      ],
      sorted.map(item => [
        formatDate(item.date),
        item.title,
        ...(clients ? [clientCell(clients, item.id) || "—"] : []),
        categoryCell(categories ?? [], item),
        item.type === "income" ? "Income" : "Expense",
        {
          text: moneyFixed(item.amount),
          color: item.type === "income" ? w.colors.income : w.colors.expense
        },
        noteText(item, formatDate) || "—"
      ]),
      { size: 8 }
    );
  }

  w.footer([
    "Generated by MaxLedger. Keep this report private because it contains financial information."
  ]);
}
