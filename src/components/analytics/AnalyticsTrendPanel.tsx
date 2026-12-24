import { lazy, Suspense } from "react";
import { BarChart3 } from "lucide-react";
import ChartBoundary from "../shared/ChartBoundary";
import ChartSkeleton from "../shared/ChartSkeleton";
import EmptyState from "../shared/EmptyState";
import {
  compactCurrency,
  currency,
  monthName
} from "../../services/insights/analyticsFormat";
import type { ReportMode } from "../../services/insights/analyticsPeriod";

// The chart library is large and only this panel needs it, so it loads on
// demand. A skeleton of the same height holds its place meanwhile.
const AnalyticsTrendChart = lazy(() => import("./AnalyticsTrendChart"));

interface Props {
  mode: ReportMode;
  selectedYear: string;
  selectedMonth: string;
  trendData: { month: string; income: number; expenses: number }[];
  /** One plain sentence about the chart, for people who cannot see it. */
  trendSummary: string;
  /** True when the person asked for less motion. */
  reduced: boolean;
  /** Entrance class from the screen ("mx-rise-in" or empty). */
  className?: string;
}

/** The income vs expenses chart, its key, summary and table view. */
export default function AnalyticsTrendPanel({
  mode,
  selectedYear,
  selectedMonth,
  trendData,
  trendSummary,
  reduced,
  className = ""
}: Props) {
  return (
    <section
      className={`analytics-panel an-panel-main ${className}`.trim()}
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
              <span className="an-legend-swatch an-legend-income" aria-hidden="true" />
              Income
            </li>
            <li>
              <span className="an-legend-swatch an-legend-expense" aria-hidden="true" />
              Expenses
            </li>
          </ul>

          <div className="analytics-chart an-chart-main">
            <ChartBoundary>
              <Suspense fallback={<ChartSkeleton />}>
                <AnalyticsTrendChart
                  data={trendData}
                  animate={!reduced}
                  formatMoney={currency}
                  formatCompact={compactCurrency}
                  startAtEnd={mode !== "yearly"}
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
  );
}
