import { lazy, Suspense } from "react";
import { TrendingUp } from "lucide-react";
import ChartBoundary from "../shared/ChartBoundary";
import ChartSkeleton from "../shared/ChartSkeleton";
import DeltaCard from "../shared/DeltaCard";
import EmptyState from "../shared/EmptyState";
import {
  changeTone,
  currency,
  dateLabel,
  describeChange,
  monthName
} from "../../services/insights/analyticsFormat";
import type {
  CategoryIncrease,
  IncomeSource,
  IncomeSummary,
  TrendPoint
} from "../../services/insights/insights";

const SpendingPieChart = lazy(() => import("./SpendingPieChart"));

interface Props {
  periodLabel: string;
  incomeStats: IncomeSummary;
  /** Yearly view only: the month that earned the most. */
  bestMonth: TrendPoint | null;
  incomeSlices: { name: string; value: number }[];
  incomeSourceRows: IncomeSource[];
  incomeSliceColor: (index: number) => string;
  /** Monthly view only: which sources moved against the month before. */
  incomeChanges: { previousLabel: string; items: CategoryIncrease[] } | null;
  /** True when the person asked for less motion. */
  reduced: boolean;
}

/** Income for the chosen period: figures, sources chart and list, changes. */
export default function IncomeInsightsPanel({
  periodLabel,
  incomeStats,
  bestMonth,
  incomeSlices,
  incomeSourceRows,
  incomeSliceColor,
  incomeChanges,
  reduced
}: Props) {
  return (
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
            <DeltaCard label="Entries" value={incomeStats.count} />

            <DeltaCard
              label="Average"
              className="income"
              value={currency(incomeStats.average)}
            />

            <DeltaCard
              label="Largest"
              className="income"
              value={currency(incomeStats.largest?.amount ?? 0)}
            />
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

          <p className="insight-note">Compared with {incomeChanges.previousLabel}</p>
        </div>
      )}
    </section>
  );
}
