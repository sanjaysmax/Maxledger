import DeltaCard from "../shared/DeltaCard";
import {
  changeTone,
  currency,
  describeChange,
  signedCurrency
} from "../../services/insights/analyticsFormat";
import type {
  CategoryIncrease,
  MonthEndForecast,
  MonthOverMonth
} from "../../services/insights/insights";

interface Props {
  insights: {
    previousLabel: string;
    change: MonthOverMonth;
    increases: CategoryIncrease[];
    forecast: MonthEndForecast | null;
  };
}

/** Monthly view only: this month against the month before, plus the forecast. */
export default function SpendingInsightsPanel({ insights }: Props) {
  return (
    <section className="analytics-panel" aria-label="Spending insights">
      <div className="analytics-heading">
        <h3>Spending insights</h3>
        <p>Compared with {insights.previousLabel}</p>
      </div>

      <div className="an-deltas">
        <DeltaCard
          label="Income"
          className={`an-tone-${changeTone(insights.change.income, true) || "flat"}`}
          value={describeChange(insights.change.income)}
        />

        <DeltaCard
          label="Expenses"
          className={`an-tone-${changeTone(insights.change.expenses, false) || "flat"}`}
          value={describeChange(insights.change.expenses)}
        />

        <DeltaCard
          label="Net savings"
          className={`an-tone-${changeTone(insights.change.savings, true) || "flat"}`}
          value={describeChange(insights.change.savings)}
        />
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
            <p className={insights.forecast.projectedEndBalance < 0 ? "expense" : ""}>
              {signedCurrency(insights.forecast.projectedEndBalance)}
            </p>
          </div>

          <p className="insight-note">
            Balance today {signedCurrency(insights.forecast.balanceNow)}, minus about{" "}
            {currency(insights.forecast.projectedExpenses)} more spending (
            {currency(insights.forecast.dailySpend)} a day for the{" "}
            {insights.forecast.daysLeft} days left). New income is not guessed.
            {insights.forecast.early &&
              " It is early in the month, so this is a rough guess."}
          </p>
        </div>
      )}
    </section>
  );
}
