import { useMemo } from "react";
import type { Category, Transaction } from "../../types";
import {
  spendingColor,
  incomeColor,
  OTHER_COLOR
} from "../../services/insights/chartTheme";
import {
  bestIncomeMonth,
  incomeBySource,
  incomeCategoryChanges,
  incomeSummary,
  monthKeyOf,
  monthlyTrend,
  previousMonthKey
} from "../../services/insights/insights";
import { sumMoney } from "../../services/money/money";
import { monthName } from "../../services/insights/analyticsFormat";
import {
  dateFromKey,
  type AnalyticsPeriod
} from "../../services/insights/analyticsPeriod";

interface Input {
  categories: Category[];
  transactions: Transaction[];
  /** The rows of the chosen period. */
  filteredTransactions: Transaction[];
  mode: AnalyticsPeriod["mode"];
  selectedMonth: string;
  selectedYear: string;
  today: string;
}

/** Income figures and chart colours for the Analytics screen. */
export function useIncomeInsights({
  categories,
  transactions,
  filteredTransactions,
  mode,
  selectedMonth,
  selectedYear,
  today
}: Input) {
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

    const now = dateFromKey(today);
    const throughDay = selectedMonth === monthKeyOf(now) ? now.getDate() : undefined;
    const previousName = monthName(previousMonthKey(selectedMonth));

    return {
      previousLabel:
        throughDay === undefined
          ? previousName
          : `${previousName}, same days (1–${throughDay})`,
      items: incomeCategoryChanges(transactions, selectedMonth, 3, throughDay)
    };
  }, [mode, transactions, selectedMonth, today]);

  // Yearly view only: the month that earned the most.
  const bestMonth = useMemo(
    () =>
      mode === "yearly"
        ? bestIncomeMonth(monthlyTrend(transactions, `${selectedYear}-12`, 12))
        : null,
    [mode, transactions, selectedYear]
  );

  return {
    incomeStats,
    incomeSourceRows,
    incomeSlices,
    incomeSliceColor,
    expenseColor,
    incomeChanges,
    bestMonth
  };
}
