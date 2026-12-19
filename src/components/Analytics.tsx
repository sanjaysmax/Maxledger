import {
  exportCategoryOptions,
  matchesExportSelection,
  parentOf
} from "../services/categoryTree";
import { lazy, Suspense, useCallback, useMemo, useState } from "react";
import { useMotion } from "../services/motionPref";
import {
  BarChart3,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  TrendingDown,
  TrendingUp,
  Wallet
} from "lucide-react";
import type { CashDistribution, Category, PendingPayment, Transaction } from "../types";
import { NO_CLIENT } from "../services/cashExportScope";
import { splitClients } from "../services/clientList";
import {
  buildClientLookup,
  buildClientLabels,
  clientsInEntries,
  matchesClientSelection,
  type ClientLabels
} from "../services/transactionClients";
import EmptyState from "./EmptyState";
import ChartSkeleton from "./ChartSkeleton";
import ChartBoundary from "./ChartBoundary";
import CountUp from "./CountUp";
import { spendingColor, incomeColor, OTHER_COLOR } from "../services/chartTheme";
import { printPeriodFinancialReport } from "../services/report";
import { exportFinancialReportExcel } from "../services/excel";
import {
  bestIncomeMonth,
  categoryIncreases,
  forecastMonthEnd,
  incomeBySource,
  incomeCategoryChanges,
  incomeSummary,
  monthKeyOf,
  monthlyTrend,
  monthOverMonth,
  monthsBetween,
  previousMonthKey,
  type Change,
  type TrendPoint
} from "../services/insights";
import { addMoney, sumMoney } from "../services/money";
import { computePeriodRange } from "../services/periodRange";
import { calculateTotals } from "../services/totals";
import { localToday } from "../services/pendingMath";

interface Props {
  /** Used to roll sub categories up into their main category. */
  categories?: Category[];
  transactions: Transaction[];
  /** Included in the PDF report so it shows what is still to be collected. */
  pendingPayments: PendingPayment[];
  /** Events, so an event expense can be tied to its client. */
  distributions?: CashDistribution[];
  period: AnalyticsPeriod;
  onPeriodChange: (period: AnalyticsPeriod) => void;
  /** Receives exactly the rows chosen by the period, category and client filters. */
  onExportCSV: (transactions: Transaction[], clients: ClientLabels) => void;
}

export type ReportMode = "monthly" | "yearly" | "custom";

/** The chosen report period. The Analytics tab keeps it, so it survives a switch to Insights or Planner. */
export interface AnalyticsPeriod {
  mode: ReportMode;
  /** "YYYY-MM" */
  month: string;
  /** "YYYY" */
  year: string;
  /** Custom range start, "YYYY-MM-DD" */
  from: string;
  /** Custom range end, "YYYY-MM-DD" */
  to: string;
}

// The chart library is large and only this one chart needs it, so it loads on
// demand. A skeleton of the same height holds its place meanwhile.
const AnalyticsTrendChart = lazy(() => import("./AnalyticsTrendChart"));
const SpendingPieChart = lazy(() => import("./SpendingPieChart"));

const currency = (amount: number) =>
  `₹${amount.toLocaleString("en-IN", {
    maximumFractionDigits: 0
  })}`;

/** Rupees with the minus sign in front: -₹3,000. */
const signedCurrency = (amount: number) =>
  amount < 0 ? `-${currency(-amount)}` : currency(amount);

const monthName = (month: string) => {
  const [year, mon] = month.split("-").map(Number);

  return new Date(year, mon - 1, 1).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric"
  });
};

/** "▲ ₹200 (20%)", "▼ ₹250 (25%)", "▲ ₹300 (new)" or "No change". */
function describeChange(item: Change): string {
  if (item.change === 0) return "No change";

  const arrow = item.change > 0 ? "▲" : "▼";
  const size = currency(Math.abs(item.change));
  const percent = item.percent === null ? "new" : `${Math.abs(item.percent).toFixed(0)}%`;

  return `${arrow} ${size} (${percent})`;
}

/** Colour for a change. For expenses, going up is the bad direction. */
function changeTone(item: Change, upIsGood: boolean): string {
  if (item.change === 0) return "";

  return item.change > 0 === upIsGood ? "income" : "expense";
}

/** "12 Nov 2026" for a "YYYY-MM-DD" date. */
const dateLabel = (date: string) => {
  const [year, month, day] = date.split("-").map(Number);

  return new Date(year, month - 1, day).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
};

const compactCurrency = (amount: number) => {
  if (amount >= 10000000) return `₹${+(amount / 10000000).toFixed(1)}Cr`;
  if (amount >= 100000) return `₹${+(amount / 100000).toFixed(1)}L`;
  if (amount >= 1000) return `₹${+(amount / 1000).toFixed(1)}K`;
  return `₹${amount}`;
};

/**
 * One or two plain sentences that say what the main chart shows, for people
 * who cannot see it. Counts and a maximum only; it adds no new figures.
 */
function describeTrend(
  data: { month: string; income: number; expenses: number }[]
): string {
  const active = data.filter(point => point.income > 0 || point.expenses > 0);

  if (active.length === 0) return "";

  const covered = active.filter(point => point.income >= point.expenses).length;
  const highest = active.reduce((best, point) =>
    point.expenses > best.expenses ? point : best
  );

  const sentences = [
    `Income covered spending in ${covered} of ${active.length} ${
      active.length === 1 ? "month" : "months"
    }.`
  ];

  if (highest.expenses > 0) {
    sentences.push(
      `Spending was highest in ${highest.month} at ${currency(highest.expenses)}.`
    );
  }

  return sentences.join(" ");
}

const monthKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

const currentDate = new Date();

/** This month, this year, and the year so far as the custom range. */
export function defaultAnalyticsPeriod(): AnalyticsPeriod {
  const now = new Date();

  return {
    mode: "monthly",
    month: monthKey(now),
    year: String(now.getFullYear()),
    from: `${now.getFullYear()}-01-01`,
    to: localToday()
  };
}

/** Key for entries that have no sub category. Cannot clash with a typed name. */
const NO_SUB = "\u0000none";

export default function Analytics({
  categories = [],
  transactions,
  pendingPayments,
  distributions = [],
  period,
  onPeriodChange,
  onExportCSV
}: Props) {
  const {
    mode,
    month: selectedMonth,
    year: selectedYear,
    from: startDate,
    to: endDate
  } = period;
  const setMode = (next: ReportMode) => onPeriodChange({ ...period, mode: next });
  const setSelectedMonth = (next: string) => onPeriodChange({ ...period, month: next });
  const setSelectedYear = (next: string) => onPeriodChange({ ...period, year: next });
  const setStartDate = (next: string) => onPeriodChange({ ...period, from: next });
  const setEndDate = (next: string) => onPeriodChange({ ...period, to: next });

  // Chosen export categories. An empty list means every category.
  const [exportSelected, setExportSelected] = useState<string[]>([]);
  // Chosen export clients. An empty list means every client.
  const [exportClientsSelected, setExportClientsSelected] = useState<string[]>([]);

  const years = useMemo(() => {
    const available = transactions
      .map(item => Number(item.date.slice(0, 4)))
      .filter(year => Number.isFinite(year) && year > 0);

    const allYears = [currentDate.getFullYear(), ...available];

    return [...new Set(allYears)].sort((a, b) => b - a);
  }, [transactions]);

  const filteredTransactions = useMemo(() => {
    return transactions.filter(item => {
      if (mode === "monthly") {
        return item.date.slice(0, 7) === selectedMonth;
      }

      if (mode === "yearly") {
        return item.date.slice(0, 4) === selectedYear;
      }

      return (
        startDate &&
        endDate &&
        startDate <= endDate &&
        item.date >= startDate &&
        item.date <= endDate
      );
    });
  }, [transactions, mode, selectedMonth, selectedYear, startDate, endDate]);

  const {
    income: totalIncome,
    expenses: totalExpenses,
    savings,
    savingsRate
  } = useMemo(() => calculateTotals(filteredTransactions), [filteredTransactions]);

  // Where an expense is listed: under its main category, with its own name as
  // the sub row. An entry in a plain category keeps its old text sub category.
  const placeOf = useCallback(
    (item: Transaction) => {
      const found = categories.find(
        c => c.name === item.category && c.type === item.type
      );
      const parent = found ? parentOf(categories, found) : undefined;

      return parent
        ? { main: parent.name, sub: item.category }
        : { main: item.category, sub: item.subCategory || NO_SUB };
    },
    [categories]
  );

  const categoryData = useMemo(() => {
    const totals: Record<string, number> = {};

    filteredTransactions
      .filter(item => item.type === "expense")
      .forEach(item => {
        const { main } = placeOf(item);
        totals[main] = addMoney(totals[main] || 0, item.amount);
      });

    return Object.entries(totals)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [filteredTransactions, placeOf]);

  // Expense totals per sub category, for the rows under each main category.
  // Entries with no sub category are grouped as "No sub category", and that
  // row is only shown when the category also has at least one real sub.
  const subData = useMemo(() => {
    const totals: Record<string, Record<string, number>> = {};

    filteredTransactions
      .filter(item => item.type === "expense")
      .forEach(item => {
        const { main, sub: key } = placeOf(item);
        const bucket = (totals[main] ||= {});
        bucket[key] = addMoney(bucket[key] || 0, item.amount);
      });

    const result: Record<string, { name: string; value: number }[]> = {};

    Object.entries(totals).forEach(([category, bucket]) => {
      if (!Object.keys(bucket).some(name => name !== NO_SUB)) return;
      result[category] = Object.entries(bucket)
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value);
    });

    return result;
  }, [filteredTransactions, placeOf]);

  // The chart follows the period you picked: six months ending at the chosen
  // month, the twelve months of the chosen year, or the months a custom range
  // touches (latest 12). It never drifts to "today".
  const trendData = useMemo(() => {
    const labelFor = (month: string, withYear: boolean) => {
      const [year, mon] = month.split("-").map(Number);

      return new Date(year, mon - 1, 1).toLocaleDateString("en-IN", {
        month: "short",
        ...(withYear ? { year: "2-digit" as const } : {})
      });
    };

    let points: TrendPoint[];

    if (mode === "yearly") {
      points = monthlyTrend(transactions, `${selectedYear}-12`, 12);
    } else if (mode === "custom") {
      const months = monthsBetween(startDate, endDate, 12);

      points = months.length
        ? monthlyTrend(transactions, months[months.length - 1], months.length)
        : [];
    } else {
      points = monthlyTrend(transactions, selectedMonth, 6);
    }

    return points.map(point => ({
      month: labelFor(point.month, mode !== "yearly"),
      income: point.income,
      expenses: point.expenses
    }));
  }, [transactions, mode, selectedYear, selectedMonth, startDate, endDate]);

  const periodLabel = useMemo(() => {
    if (mode === "monthly") {
      const [year, month] = selectedMonth.split("-").map(Number);

      return new Date(year, month - 1, 1).toLocaleDateString("en-IN", {
        month: "long",
        year: "numeric"
      });
    }

    if (mode === "yearly") {
      return selectedYear;
    }

    return startDate && endDate ? `${startDate} to ${endDate}` : "Select date range";
  }, [mode, selectedMonth, selectedYear, startDate, endDate]);

  const invalidRange =
    mode === "custom" && (!startDate || !endDate || startDate > endDate);

  const insights = useMemo(() => {
    if (mode !== "monthly") return null;

    const now = new Date();
    const isRunning = selectedMonth === monthKeyOf(now);

    // A month that is still running is compared with the same days of the
    // month before, not with all of it.
    const throughDay = isRunning ? now.getDate() : undefined;
    const change = monthOverMonth(transactions, selectedMonth, throughDay);
    if (!change.hasData) return null;

    const previousName = monthName(previousMonthKey(selectedMonth));

    return {
      previousLabel:
        throughDay === undefined
          ? previousName
          : `${previousName}, same days (1–${throughDay})`,
      change,
      increases: categoryIncreases(transactions, selectedMonth, 3, throughDay),
      forecast:
        selectedMonth === monthKeyOf(now) ? forecastMonthEnd(transactions, now) : null
    };
  }, [mode, transactions, selectedMonth]);

  // Income insights follow the chosen period in every mode.
  const incomeStats = useMemo(
    () => incomeSummary(filteredTransactions),
    [filteredTransactions]
  );

  // The five biggest sources; anything smaller is grouped so the list stays short.
  const incomeSourceRows = useMemo(() => {
    const sources = incomeBySource(filteredTransactions);
    const top = sources.slice(0, 5);
    const rest = sources.slice(5);

    if (rest.length === 0) return top;

    return [
      ...top,
      {
        category: `Other sources (${rest.length})`,
        total: sumMoney(rest.map(item => item.total)),
        count: rest.reduce((sum, item) => sum + item.count, 0),
        share: rest.reduce((sum, item) => sum + item.share, 0)
      }
    ];
  }, [filteredTransactions]);

  // Donut slices for income sources, in the same order as the list under it.
  const incomeSlices = useMemo(
    () => incomeSourceRows.map(row => ({ name: row.category, value: row.total })),
    [incomeSourceRows]
  );

  // Each category's own colour (the one picked in Categories), so the charts
  // and lists match the rest of the app. A category with no colour falls back
  // to the old green / red ramp.
  const categoryColors = useMemo(() => {
    const map = new Map<string, string>();

    categories.forEach(item => {
      if (item.color) map.set(`${item.type}:${item.name}`, item.color);
    });

    return map;
  }, [categories]);

  const incomeSliceColor = (index: number): string => {
    const name = incomeSourceRows[index]?.category ?? "";

    if (/^Other sources \(\d+\)$/.test(name)) return OTHER_COLOR;

    return categoryColors.get(`income:${name}`) ?? incomeColor(index);
  };

  const expenseColor = (name: string, index: number): string =>
    categoryColors.get(`expense:${name}`) ?? spendingColor(index);

  // Monthly view only: which income sources moved against the month before.
  const incomeChanges = useMemo(() => {
    if (mode !== "monthly") return null;

    const now = new Date();
    const throughDay = selectedMonth === monthKeyOf(now) ? now.getDate() : undefined;
    const previousName = monthName(previousMonthKey(selectedMonth));

    return {
      previousLabel:
        throughDay === undefined
          ? previousName
          : `${previousName}, same days (1–${throughDay})`,
      items: incomeCategoryChanges(transactions, selectedMonth, 3, throughDay)
    };
  }, [mode, transactions, selectedMonth]);

  // Yearly view only: the month that earned the most.
  const bestMonth = useMemo(
    () =>
      mode === "yearly"
        ? bestIncomeMonth(monthlyTrend(transactions, `${selectedYear}-12`, 12))
        : null,
    [mode, transactions, selectedYear]
  );

  // Choices for the export filter, from the chosen period: each main category,
  // then its sub categories. A main takes in all its sub categories.
  const exportCategories = useMemo(
    () => exportCategoryOptions(categories, filteredTransactions),
    [categories, filteredTransactions]
  );

  // Chosen categories that exist in the current period. If none are left
  // (for example after changing the period), the export covers all categories.
  const activeCategories = useMemo(
    () =>
      exportSelected.filter(key => exportCategories.some(option => option.key === key)),
    [exportSelected, exportCategories]
  );
  const allCategories = activeCategories.length === 0;

  // Clients found on the entries of the chosen period, for the client filter.
  const clientsOf = useMemo(
    () => buildClientLookup(pendingPayments, distributions),
    [pendingPayments, distributions]
  );
  const exportClientNames = useMemo(
    () => clientsInEntries(filteredTransactions, clientsOf),
    [filteredTransactions, clientsOf]
  );
  const exportClientOptions = useMemo(
    () => (exportClientNames.length > 0 ? [...exportClientNames, NO_CLIENT] : []),
    [exportClientNames]
  );
  const activeClients = useMemo(
    () => exportClientsSelected.filter(name => exportClientOptions.includes(name)),
    [exportClientsSelected, exportClientOptions]
  );
  const allClients = activeClients.length === 0;

  // Clients saved on payments or events that have no entry in this period yet.
  // Pending payments only reach the report once money is received.
  const unusedClients = useMemo(() => {
    const used = new Set(exportClientNames.map(name => name.toLowerCase()));
    const saved = new Map<string, string>();
    for (const source of [...pendingPayments, ...distributions]) {
      for (const name of splitClients(source.clientName)) {
        if (!used.has(name.toLowerCase())) saved.set(name.toLowerCase(), name);
      }
    }
    return [...saved.values()].sort((a, b) => a.localeCompare(b));
  }, [pendingPayments, distributions, exportClientNames]);

  const exportRows = useMemo(
    () =>
      allCategories && allClients
        ? filteredTransactions
        : filteredTransactions.filter(
            item =>
              (allCategories ||
                matchesExportSelection(categories, item, activeCategories)) &&
              (allClients || matchesClientSelection(clientsOf(item), activeClients))
          ),
    [
      categories,
      filteredTransactions,
      activeCategories,
      allCategories,
      clientsOf,
      activeClients,
      allClients
    ]
  );

  // Client names shown beside each exported row.
  const exportClientLabels = useMemo(
    () => buildClientLabels(exportRows, clientsOf),
    [exportRows, clientsOf]
  );

  const exportLabel = [
    periodLabel,
    allCategories
      ? ""
      : activeCategories.length <= 2
        ? activeCategories.join(", ")
        : `${activeCategories.length} categories`,
    allClients
      ? ""
      : activeClients.length <= 2
        ? activeClients.map(name => (name === NO_CLIENT ? "No client" : name)).join(", ")
        : `${activeClients.length} clients`
  ]
    .filter(Boolean)
    .join(" - ");

  const toggleExportClient = (name: string) =>
    setExportClientsSelected(current =>
      current.includes(name) ? current.filter(item => item !== name) : [...current, name]
    );

  const toggleExportCategory = (name: string) =>
    setExportSelected(current =>
      current.includes(name) ? current.filter(item => item !== name) : [...current, name]
    );

  const canExport = !invalidRange && exportRows.length > 0;

  // The report's pending section covers the same dates as its transactions.
  const reportRange = useMemo(
    () =>
      computePeriodRange(mode, {
        day: "",
        month: selectedMonth,
        year: selectedYear,
        from: startDate,
        to: endDate
      }),
    [mode, selectedMonth, selectedYear, startDate, endDate]
  );

  const exportPDF = () => {
    printPeriodFinancialReport(
      exportRows,
      exportLabel,
      // Pending payments have no category, so only add them to the full report.
      allCategories && allClients ? pendingPayments : undefined,
      { from: reportRange.from, to: reportRange.to },
      categories,
      exportClientLabels
    );
  };

  const exportExcel = () => {
    void exportFinancialReportExcel(
      exportRows,
      exportLabel,
      categories,
      exportClientLabels
    );
  };

  // Step the chosen month back or forward. A cleared month input is ignored.
  const shiftMonth = (delta: number) => {
    const [year, month] = selectedMonth.split("-").map(Number);

    if (!year || !month) return;

    setSelectedMonth(monthKey(new Date(year, month - 1 + delta, 1)));
  };

  const isCurrentMonth = selectedMonth >= monthKey(currentDate);

  // Display only: the exact figures are what the screen shows when it stops.
  const { reduced } = useMotion();
  const trendSummary = describeTrend(trendData);

  return (
    <section className="analytics-page">
      <div className="welcome">
        <p>Financial insights</p>
        <h2>Your analytics.</h2>
        <span>Understand where your money goes.</span>
      </div>

      {transactions.length > 0 && (
        <section className="analytics-panel an-period" aria-label="Report period">
          <div className="filter-tabs" role="group" aria-label="Period type">
            <button
              type="button"
              className={mode === "monthly" ? "filter-active" : ""}
              aria-pressed={mode === "monthly"}
              onClick={() => setMode("monthly")}
            >
              Monthly
            </button>

            <button
              type="button"
              className={mode === "yearly" ? "filter-active" : ""}
              aria-pressed={mode === "yearly"}
              onClick={() => setMode("yearly")}
            >
              Yearly
            </button>

            <button
              type="button"
              className={mode === "custom" ? "filter-active" : ""}
              aria-pressed={mode === "custom"}
              onClick={() => setMode("custom")}
            >
              Custom
            </button>
          </div>

          {mode === "monthly" && (
            <div className="an-month-nav">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => shiftMonth(-1)}
              >
                <ChevronLeft size={18} strokeWidth={1.5} />
              </button>

              <label className="analytics-date-control">
                Select month
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={event => setSelectedMonth(event.target.value)}
                />
              </label>

              <button
                type="button"
                aria-label="Next month"
                disabled={isCurrentMonth}
                onClick={() => shiftMonth(1)}
              >
                <ChevronRight size={18} strokeWidth={1.5} />
              </button>
            </div>
          )}

          {mode === "yearly" && (
            <label className="analytics-date-control">
              Select year
              <select
                value={selectedYear}
                onChange={event => setSelectedYear(event.target.value)}
              >
                {years.map(year => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
            </label>
          )}

          {mode === "custom" && (
            <div className="analytics-custom-range">
              <label>
                From
                <input
                  type="date"
                  value={startDate}
                  max={endDate || undefined}
                  onChange={event => setStartDate(event.target.value)}
                />
              </label>

              <label>
                To
                <input
                  type="date"
                  value={endDate}
                  min={startDate || undefined}
                  onChange={event => setEndDate(event.target.value)}
                />
              </label>
            </div>
          )}
        </section>
      )}

      {transactions.length === 0 ? (
        <EmptyState
          icon={<BarChart3 />}
          title="No transactions yet"
          hint="Add income or an expense and your analytics will appear here."
        />
      ) : invalidRange ? (
        <EmptyState
          icon={<CalendarDays />}
          title="Check your date range"
          hint="The start date must be on or before the end date."
        />
      ) : (
        <>
          <section
            className="an-hero mx-card mx-card--hero"
            aria-label="Financial summary"
          >
            <span className="an-eyebrow">{periodLabel} · Net savings</span>
            <p className={savings < 0 ? "an-hero-amount an-negative" : "an-hero-amount"}>
              <CountUp value={savings} id="analytics-savings">
                {shown => signedCurrency(shown)}
              </CountUp>
            </p>
            <span className="double-rule mx-grow-x" aria-hidden="true" />

            <div
              className="an-rate"
              role="progressbar"
              aria-label="Savings rate"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(Math.min(100, Math.max(0, savingsRate)))}
            >
              <span
                className="mx-grow-x"
                style={{ width: `${Math.min(100, Math.max(0, savingsRate))}%` }}
              />
            </div>

            <p className="an-rate-text">
              {totalIncome <= 0
                ? totalExpenses > 0
                  ? "No income in this period"
                  : "No activity in this period"
                : savingsRate >= 0
                  ? `Saving ${savingsRate.toFixed(1)}% of income`
                  : `Spent ${(100 - savingsRate).toFixed(1)}% of income`}
            </p>

            <div className="an-flows">
              <div className="an-flow an-flow-in mx-card-inner">
                <TrendingUp size={18} strokeWidth={1.5} aria-hidden="true" />
                <span>Income</span>
                <strong>
                  <CountUp value={totalIncome} id="analytics-income">
                    {shown => currency(shown)}
                  </CountUp>
                </strong>
              </div>

              <div className="an-flow an-flow-out mx-card-inner">
                <TrendingDown size={18} strokeWidth={1.5} aria-hidden="true" />
                <span>Expenses</span>
                <strong>
                  <CountUp value={totalExpenses} id="analytics-expenses">
                    {shown => currency(shown)}
                  </CountUp>
                </strong>
              </div>
            </div>
          </section>

          <section
            className="analytics-panel an-panel-main"
            aria-label="Income versus expenses chart"
          >
            <div className="analytics-heading">
              <h3>Income vs expenses</h3>
              <p>
                {mode === "yearly"
                  ? `Monthly trend · ${selectedYear}`
                  : mode === "custom"
                    ? "Months in your range"
                    : `6 months to ${monthName(selectedMonth)}`}
              </p>
            </div>

            {trendData.every(item => item.income === 0 && item.expenses === 0) ? (
              <EmptyState
                compact
                icon={<BarChart3 size={18} strokeWidth={1.5} />}
                title="No trends yet"
                hint="Add transactions to see your monthly trends."
              />
            ) : (
              <>
                <ul className="an-legend" aria-label="Chart key">
                  <li>
                    <span
                      className="an-legend-swatch an-legend-income"
                      aria-hidden="true"
                    />
                    Income
                  </li>
                  <li>
                    <span
                      className="an-legend-swatch an-legend-expense"
                      aria-hidden="true"
                    />
                    Expenses
                  </li>
                </ul>

                <div
                  className="analytics-chart an-chart-main"
                  role="img"
                  aria-label={trendSummary}
                >
                  <ChartBoundary>
                    <Suspense fallback={<ChartSkeleton />}>
                      <AnalyticsTrendChart
                        data={trendData}
                        animate={!reduced}
                        formatMoney={currency}
                        formatCompact={compactCurrency}
                      />
                    </Suspense>
                  </ChartBoundary>
                </div>

                <p className="an-chart-summary">{trendSummary}</p>

                <details className="an-chart-table">
                  <summary>View as table</summary>
                  <table>
                    <caption className="an-sr-only">Income and expenses by month</caption>
                    <thead>
                      <tr>
                        <th scope="col">Month</th>
                        <th scope="col">Income</th>
                        <th scope="col">Expenses</th>
                      </tr>
                    </thead>
                    <tbody>
                      {trendData.map(point => (
                        <tr key={point.month}>
                          <th scope="row">{point.month}</th>
                          <td>{currency(point.income)}</td>
                          <td>{currency(point.expenses)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </details>
              </>
            )}
          </section>

          {insights && (
            <section className="analytics-panel" aria-label="Spending insights">
              <div className="analytics-heading">
                <h3>Spending insights</h3>
                <p>Compared with {insights.previousLabel}</p>
              </div>

              <div className="an-deltas">
                <article className="an-delta">
                  <span>Income</span>
                  <p
                    className={`an-tone-${changeTone(insights.change.income, true) || "flat"}`}
                  >
                    {describeChange(insights.change.income)}
                  </p>
                </article>

                <article className="an-delta">
                  <span>Expenses</span>
                  <p
                    className={`an-tone-${changeTone(insights.change.expenses, false) || "flat"}`}
                  >
                    {describeChange(insights.change.expenses)}
                  </p>
                </article>

                <article className="an-delta">
                  <span>Net savings</span>
                  <p
                    className={`an-tone-${changeTone(insights.change.savings, true) || "flat"}`}
                  >
                    {describeChange(insights.change.savings)}
                  </p>
                </article>
              </div>

              <div className="insight-block">
                <h4>Biggest increases</h4>

                {insights.increases.length === 0 ? (
                  <p className="insight-note">No category cost more than last month.</p>
                ) : (
                  <div className="analytics-category-list">
                    {insights.increases.map(item => (
                      <div className="analytics-category-row" key={item.category}>
                        <span>{item.category}</span>
                        <strong className="expense-text">{describeChange(item)}</strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {insights.forecast && (
                <div className="insight-block">
                  <h4>Month-end forecast</h4>

                  <div className="an-delta an-forecast">
                    <span>Expected balance on the last day</span>
                    <p
                      className={
                        insights.forecast.projectedEndBalance < 0 ? "expense" : ""
                      }
                    >
                      {signedCurrency(insights.forecast.projectedEndBalance)}
                    </p>
                  </div>

                  <p className="insight-note">
                    Balance today {signedCurrency(insights.forecast.balanceNow)}, minus
                    about {currency(insights.forecast.projectedExpenses)} more spending (
                    {currency(insights.forecast.dailySpend)} a day for the{" "}
                    {insights.forecast.daysLeft} days left). New income is not guessed.
                    {insights.forecast.early &&
                      " It is early in the month, so this is a rough guess."}
                  </p>
                </div>
              )}
            </section>
          )}

          <section className="analytics-panel" aria-label="Income insights">
            <div className="analytics-heading">
              <h3>Income insights</h3>
              <p>{periodLabel}</p>
            </div>

            {incomeStats.count === 0 ? (
              <EmptyState
                compact
                icon={<TrendingUp size={18} strokeWidth={1.5} />}
                title="No income in this period"
                hint="Pick another period or add an income entry."
              />
            ) : (
              <>
                <div className="an-deltas">
                  <article className="an-delta">
                    <span>Entries</span>
                    <p>{incomeStats.count}</p>
                  </article>

                  <article className="an-delta">
                    <span>Average</span>
                    <p className="income">{currency(incomeStats.average)}</p>
                  </article>

                  <article className="an-delta">
                    <span>Largest</span>
                    <p className="income">{currency(incomeStats.largest?.amount ?? 0)}</p>
                  </article>
                </div>

                {incomeStats.largest && (
                  <p className="insight-note">
                    Largest income: {incomeStats.largest.title} on{" "}
                    {dateLabel(incomeStats.largest.date)}.
                    {bestMonth &&
                      ` Best month: ${monthName(bestMonth.month)} (${currency(
                        bestMonth.income
                      )}).`}
                  </p>
                )}

                <div className="insight-block">
                  <h4>Income sources</h4>

                  <div
                    className="analytics-chart an-pie"
                    role="img"
                    aria-label={`Income by source: ${incomeSlices
                      .map(item => `${item.name} ${currency(item.value)}`)
                      .join(", ")}`}
                  >
                    <ChartBoundary>
                      <Suspense fallback={<ChartSkeleton label="Loading income chart" />}>
                        <SpendingPieChart
                          data={incomeSlices}
                          animate={!reduced}
                          formatMoney={currency}
                          colorFor={incomeSliceColor}
                        />
                      </Suspense>
                    </ChartBoundary>
                  </div>

                  <div className="an-cat-list">
                    {incomeSourceRows.map((item, index) => (
                      <div className="an-cat-row" key={item.category}>
                        <div className="an-cat-line">
                          <span
                            className="an-dot an-dot-income"
                            aria-hidden="true"
                            style={{ background: incomeSliceColor(index) }}
                          />
                          <span className="an-cat-name">{item.category}</span>
                          <span className="an-cat-share">{item.share.toFixed(0)}%</span>
                          <strong>{currency(item.total)}</strong>
                        </div>

                        <div className="an-cat-bar">
                          <span
                            className="mx-grow-x an-fill-income"
                            style={{
                              width: `${item.share}%`,
                              background: incomeSliceColor(index)
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            {incomeChanges && incomeChanges.items.length > 0 && (
              <div className="insight-block">
                <h4>Income changes</h4>

                <div className="analytics-category-list">
                  {incomeChanges.items.map(item => (
                    <div className="analytics-category-row" key={item.category}>
                      <span>{item.category}</span>
                      <strong className={`an-tone-${changeTone(item, true) || "flat"}`}>
                        {describeChange(item)}
                      </strong>
                    </div>
                  ))}
                </div>

                <p className="insight-note">
                  Compared with {incomeChanges.previousLabel}
                </p>
              </div>
            )}
          </section>

          <section className="analytics-panel">
            <div className="analytics-heading">
              <h3>Spending breakdown</h3>
              <p>By category · {periodLabel}</p>
            </div>

            {categoryData.length === 0 ? (
              <EmptyState
                compact
                icon={<Wallet size={18} strokeWidth={1.5} />}
                title="No expenses in this period"
                hint="Pick another period or add an expense."
              />
            ) : (
              <>
                <div className="an-cat-list">
                  {categoryData.map((item, index) => {
                    const share =
                      totalExpenses > 0 ? (item.value / totalExpenses) * 100 : 0;

                    return (
                      <div
                        className={`an-cat-row${index === 0 ? " an-cat-row-top" : ""}`}
                        key={item.name}
                      >
                        <div className="an-cat-line">
                          <span className="an-rank" aria-hidden="true">
                            {index + 1}
                          </span>
                          <span className="an-cat-name">
                            <i
                              className="an-cat-dot"
                              aria-hidden="true"
                              style={{ background: expenseColor(item.name, index) }}
                            />
                            {item.name}
                          </span>
                          <span className="an-cat-share">{share.toFixed(0)}%</span>
                          <strong>{currency(item.value)}</strong>
                        </div>

                        <div className="an-cat-bar">
                          <span
                            className="mx-grow-x an-fill-rank"
                            style={{
                              width: `${share}%`,
                              background: expenseColor(item.name, index)
                            }}
                          />
                        </div>

                        {subData[item.name] && (
                          <ul
                            className="an-sub-list"
                            aria-label={`${item.name} sub categories`}
                          >
                            {subData[item.name].map(sub => (
                              <li key={sub.name}>
                                <span>
                                  {sub.name === NO_SUB ? "No sub category" : sub.name}
                                </span>
                                <span>
                                  {item.value > 0
                                    ? ((sub.value / item.value) * 100).toFixed(0)
                                    : 0}
                                  %
                                </span>
                                <strong>{currency(sub.value)}</strong>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        </>
      )}

      {transactions.length > 0 && (
        <section className="analytics-panel an-export-panel" aria-label="Export report">
          <details className="an-export">
            <summary>
              <Download size={18} strokeWidth={1.5} aria-hidden="true" /> Export report
              <span>{canExport ? `${exportRows.length} rows` : "Nothing to export"}</span>
            </summary>

            <div className="analytics-export">
              <div
                className="analytics-export-categories"
                role="group"
                aria-label="Categories to export"
              >
                <span className="analytics-export-categories-title">Categories</span>
                <div className="chip-row chip-row-wrap">
                  <button
                    type="button"
                    className={`filter-chip${allCategories ? " filter-chip-active" : ""}`}
                    aria-pressed={allCategories}
                    onClick={() => setExportSelected([])}
                    disabled={invalidRange}
                  >
                    All categories
                  </button>
                  {exportCategories.map(option => {
                    const selected = activeCategories.includes(option.key);
                    return (
                      <button
                        key={option.key}
                        type="button"
                        className={`filter-chip${selected ? " filter-chip-active" : ""}`}
                        aria-pressed={selected}
                        onClick={() => toggleExportCategory(option.key)}
                        disabled={invalidRange}
                      >
                        {option.key}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                className="analytics-export-categories"
                role="group"
                aria-label="Clients to export"
              >
                <span className="analytics-export-categories-title">Clients</span>
                {exportClientOptions.length === 0 ? (
                  <p className="analytics-export-categories-title" role="status">
                    {unusedClients.length > 0
                      ? `${unusedClients.join(", ")} ${
                          unusedClients.length === 1 ? "is" : "are"
                        } saved on a payment or event, but no money has been received for ${
                          unusedClients.length === 1 ? "it" : "them"
                        } in this period. Receive the payment and the client will show here.`
                      : "No clients on these transactions yet. Add a client to an event or pending payment and it will show here."}
                  </p>
                ) : (
                  <div className="chip-row chip-row-wrap">
                    <button
                      type="button"
                      className={`filter-chip${allClients ? " filter-chip-active" : ""}`}
                      aria-pressed={allClients}
                      onClick={() => setExportClientsSelected([])}
                      disabled={invalidRange}
                    >
                      All clients
                    </button>
                    {exportClientOptions.map(name => {
                      const selected = activeClients.includes(name);
                      return (
                        <button
                          key={name}
                          type="button"
                          className={`filter-chip${selected ? " filter-chip-active" : ""}`}
                          aria-pressed={selected}
                          onClick={() => toggleExportClient(name)}
                          disabled={invalidRange}
                        >
                          {name === NO_CLIENT ? "No client" : name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <p className="analytics-export-count" aria-live="polite">
                {invalidRange
                  ? "Fix the date range to export."
                  : `${exportRows.length} transaction${
                      exportRows.length === 1 ? "" : "s"
                    } · ${exportLabel}`}
              </p>

              <div className="analytics-export-buttons">
                <button
                  type="button"
                  className="add-button analytics-export-primary"
                  onClick={exportPDF}
                  disabled={!canExport}
                >
                  <Download size={18} strokeWidth={1.5} aria-hidden="true" /> PDF
                </button>
                <button
                  type="button"
                  className="add-button"
                  onClick={exportExcel}
                  disabled={!canExport}
                >
                  <Download size={18} strokeWidth={1.5} aria-hidden="true" /> Excel
                </button>
                <button
                  type="button"
                  className="add-button"
                  onClick={() => onExportCSV(exportRows, exportClientLabels)}
                  disabled={!canExport}
                >
                  <Download size={18} strokeWidth={1.5} aria-hidden="true" /> CSV
                </button>
              </div>
            </div>
          </details>
        </section>
      )}
    </section>
  );
}
