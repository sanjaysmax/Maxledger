import { parentOf } from "../../services/categories/categoryTree";
import { useCallback, useMemo } from "react";
import { useMotion } from "../../services/ui/motionPref";
import { useAnalyticsEntrance } from "../../hooks/analytics/useAnalyticsEntrance";
import { useToday } from "../../hooks/shared/useToday";
import { BarChart3, CalendarDays } from "lucide-react";
import type {
  CashDistribution,
  Category,
  PendingPayment,
  Transaction
} from "../../types";
import { type ClientLabels } from "../../services/home/transactionClients";
import EmptyState from "../shared/EmptyState";
import { useAnalyticsExport } from "../../hooks/analytics/useAnalyticsExport";
import { useIncomeInsights } from "../../hooks/analytics/useIncomeInsights";
import AnalyticsHero from "./AnalyticsHero";
import AnalyticsTrendPanel from "./AnalyticsTrendPanel";
import IncomeInsightsPanel from "./IncomeInsightsPanel";
import SpendingBreakdownPanel from "./SpendingBreakdownPanel";
import SpendingInsightsPanel from "./SpendingInsightsPanel";
import ExportPanel from "./ExportPanel";
import PeriodPicker from "../shared/PeriodPicker";
import {
  categoryIncreases,
  forecastMonthEnd,
  monthKeyOf,
  monthlyTrend,
  monthOverMonth,
  monthsBetween,
  previousMonthKey,
  type TrendPoint
} from "../../services/insights/insights";
import { addMoney } from "../../services/money/money";
import { calculateTotals } from "../../services/money/totals";
import { describeTrend, monthName } from "../../services/insights/analyticsFormat";
import { NO_SUB } from "../../services/insights/analyticsBreakdown";
import {
  dateFromKey,
  describePeriod,
  yearOptions,
  type AnalyticsPeriod
} from "../../services/insights/analyticsPeriod";

// Kept so the Analytics tab and tests can keep importing these from here.
export { defaultAnalyticsPeriod } from "../../services/insights/analyticsPeriod";
export type {
  AnalyticsPeriod,
  ReportMode
} from "../../services/insights/analyticsPeriod";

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

  // Changes at local midnight, so month comparisons and the forecast do not go
  // stale if the app stays open past the end of a day or month.
  const today = useToday();

  // Read each render so the list gains the new year when the year changes.
  const thisYear = new Date().getFullYear();
  const years = useMemo(
    () => yearOptions(transactions, thisYear),
    [transactions, thisYear]
  );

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

  const periodLabel = useMemo(() => describePeriod(period), [period]);

  const invalidRange =
    mode === "custom" && (!startDate || !endDate || startDate > endDate);

  const insights = useMemo(() => {
    if (mode !== "monthly") return null;

    const now = dateFromKey(today);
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
  }, [mode, transactions, selectedMonth, today]);

  const {
    incomeStats,
    incomeSourceRows,
    incomeSlices,
    incomeSliceColor,
    expenseColor,
    incomeChanges,
    bestMonth
  } = useIncomeInsights({
    categories,
    transactions,
    filteredTransactions,
    mode,
    selectedMonth,
    selectedYear,
    today
  });

  const {
    exportCategories,
    activeCategories,
    allCategories,
    exportClientOptions,
    activeClients,
    allClients,
    unusedClients,
    exportRows,
    exportClientLabels,
    exportLabel,
    canExport,
    toggleExportClient,
    toggleExportCategory,
    clearExportCategories,
    clearExportClients,
    exportPDF,
    exportExcel
  } = useAnalyticsExport({
    categories,
    filteredTransactions,
    pendingPayments,
    distributions,
    period,
    periodLabel,
    invalidRange
  });

  // Display only: the exact figures are what the screen shows when it stops.
  const { reduced } = useMotion();
  const trendSummary = describeTrend(trendData);

  // First visit of the session only: the top of the screen rises in, one piece
  // after another (existing mx-rise-in and mx-stagger). Never replays.
  const entering = useAnalyticsEntrance();
  const rise = entering ? "mx-rise-in" : "";

  return (
    <section className={`analytics-page${entering ? " mx-stagger" : ""}`}>
      <div className={`welcome ${rise}`.trim()}>
        <p>Financial insights</p>
        <h2>Your analytics.</h2>
        <span>Understand where your money goes.</span>
      </div>

      {transactions.length > 0 && (
        <PeriodPicker
          period={period}
          years={years}
          onPeriodChange={onPeriodChange}
          className={rise}
        />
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
          <AnalyticsHero
            periodLabel={periodLabel}
            savings={savings}
            savingsRate={savingsRate}
            totalIncome={totalIncome}
            totalExpenses={totalExpenses}
            className={rise}
          />

          <AnalyticsTrendPanel
            mode={mode}
            selectedYear={selectedYear}
            selectedMonth={selectedMonth}
            trendData={trendData}
            trendSummary={trendSummary}
            reduced={reduced}
            className={rise}
          />

          {insights && <SpendingInsightsPanel insights={insights} />}

          <IncomeInsightsPanel
            periodLabel={periodLabel}
            incomeStats={incomeStats}
            bestMonth={bestMonth}
            incomeSlices={incomeSlices}
            incomeSourceRows={incomeSourceRows}
            incomeSliceColor={incomeSliceColor}
            incomeChanges={incomeChanges}
            reduced={reduced}
          />

          <SpendingBreakdownPanel
            periodLabel={periodLabel}
            categoryData={categoryData}
            subData={subData}
            totalExpenses={totalExpenses}
            expenseColor={expenseColor}
          />
        </>
      )}

      {transactions.length > 0 && (
        <ExportPanel
          invalidRange={invalidRange}
          canExport={canExport}
          rowCount={exportRows.length}
          exportLabel={exportLabel}
          categoryKeys={exportCategories.map(option => option.key)}
          activeCategories={activeCategories}
          allCategories={allCategories}
          onToggleCategory={toggleExportCategory}
          onClearCategories={clearExportCategories}
          clientOptions={exportClientOptions}
          activeClients={activeClients}
          allClients={allClients}
          unusedClients={unusedClients}
          onToggleClient={toggleExportClient}
          onClearClients={clearExportClients}
          onExportPDF={exportPDF}
          onExportExcel={exportExcel}
          onExportCSV={() => onExportCSV(exportRows, exportClientLabels)}
        />
      )}
    </section>
  );
}
