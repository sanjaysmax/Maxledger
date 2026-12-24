import { TrendingDown, TrendingUp } from "lucide-react";
import CountUp from "../shared/CountUp";
import {
  clampRate,
  currency,
  savingsRateText,
  signedCurrency
} from "../../services/insights/analyticsFormat";

interface Props {
  periodLabel: string;
  savings: number;
  savingsRate: number;
  totalIncome: number;
  totalExpenses: number;
  /** Extra classes, such as the entrance animation. */
  className?: string;
}

/** Net savings for the period, the savings rate meter, and income against expenses. */
export default function AnalyticsHero({
  periodLabel,
  savings,
  savingsRate,
  totalIncome,
  totalExpenses,
  className = ""
}: Props) {
  const rateText = savingsRateText(totalIncome, totalExpenses, savingsRate);

  return (
    <section
      className={`an-hero mx-card mx-card--hero${className ? ` ${className}` : ""}`}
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
        role="meter"
        aria-label="Savings rate"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(clampRate(savingsRate))}
        aria-valuetext={rateText}
      >
        <span className="mx-grow-x" style={{ width: `${clampRate(savingsRate)}%` }} />
      </div>

      <p className="an-rate-text">{rateText}</p>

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
  );
}
