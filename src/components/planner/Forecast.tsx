import { lazy, Suspense } from "react";
import { AlertTriangle, TrendingUp } from "lucide-react";
import EmptyState from "../shared/EmptyState";
import ChartBoundary from "../shared/ChartBoundary";
import ChartSkeleton from "../shared/ChartSkeleton";
import ForecastDetails from "./ForecastDetails";
import { WarningRow } from "./ForecastLists";
import Skeleton from "../shared/Skeleton";
import MoneyText from "../shared/MoneyText";
import PlannerStartControl from "./PlannerStartControl";
import { useForecast } from "../../hooks/planner/useForecast";
import type { ForecastInput, ForecastPeriod } from "../../services/planner/forecast";
import { compact, shortDate } from "../../services/planner/forecastLabels";
import { formatDate, money, moneyFromPaise } from "../../services/money/format";
import { remainingAmount } from "../../services/pending/pendingMath";
import { useMotion } from "../../services/ui/motionPref";

const PERIODS: { id: ForecastPeriod; label: string }[] = [
  { id: "7d", label: "7 days" },
  { id: "30d", label: "30 days" },
  { id: "90d", label: "90 days" },
  { id: "6m", label: "6 months" },
  { id: "custom", label: "Custom" }
];

// Loaded on demand so the chart library is not part of the first download.
const ForecastBalanceChart = lazy(() => import("./ForecastBalanceChart"));

/**
 * Class for the big balance. A very long amount (crores) gets a smaller size
 * so it stays on one line on a narrow phone. Display only.
 */
const heroAmountClass = (text: string, pop: boolean): string =>
  ["pl-hero-amount", text.length > 12 ? "pl-hero-amount--long" : "", pop ? "pl-pop" : ""]
    .filter(Boolean)
    .join(" ");

export default function Forecast(props: ForecastInput) {
  const { reduced } = useMotion();
  const forecast = useForecast(props);
  const { today, result, balanceData, changeRows } = forecast;
  const { period, choosePeriod, range, announcement, popKey } = forecast.view;
  const { customFrom, setCustomFrom, customTo, setCustomTo } = forecast.custom;
  const { withEstimate, setWithEstimate, showEstimate } = forecast.estimate;
  const { start, startPaise, startLoaded, undoStart } = forecast.start;
  const { applyStart, resetStart, undoReset } = forecast.start;

  const startControl = result ? (
    <PlannerStartControl
      start={start}
      today={today}
      actualPaise={result.actualBalancePaise}
      currentPaise={result.currentBalancePaise}
      closingPaise={result.closingPaise}
      closingDate={result.window.to}
      canUndo={undoStart !== null}
      onApply={applyStart}
      onReset={resetStart}
      onUndo={undoReset}
    />
  ) : null;

  // Due before today and still not fully received, oldest first.
  const overdue = (props.pendingPayments ?? [])
    .filter(
      item =>
        item.status !== "cancelled" &&
        item.expectedDate !== "" &&
        item.expectedDate < today &&
        remainingAmount(item) > 0
    )
    .sort((a, b) => a.expectedDate.localeCompare(b.expectedDate));

  const chartSummary = result
    ? `Projected balance from ${formatDate(result.window.from)} to ${formatDate(result.window.to)}. It starts at ${moneyFromPaise(result.openingPaise)}, ends at ${moneyFromPaise(result.closingPaise)}, and is lowest at ${moneyFromPaise(result.lowest.balancePaise)} on ${formatDate(result.lowest.date)}.`
    : "";

  return (
    <section className="pl-forecast" aria-label="Cash-flow forecast">
      <div className="pl-chips" role="group" aria-label="Forecast period">
        {PERIODS.map(item => (
          <button
            key={item.id}
            type="button"
            className="mx-chip"
            aria-pressed={period === item.id}
            onClick={() => choosePeriod(item)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {period === "custom" && (
        <div className="pl-custom">
          <label>
            From
            <input
              type="date"
              value={customFrom}
              min={today}
              onChange={event => setCustomFrom(event.target.value)}
            />
          </label>

          <label>
            To
            <input
              type="date"
              value={customTo}
              min={customFrom || today}
              onChange={event => setCustomTo(event.target.value)}
            />
          </label>
        </div>
      )}

      {!range && (
        <p className="pl-notice" role="alert">
          Choose a start date and an end date that is the same day or later.
        </p>
      )}

      {range?.note && <p className="pl-notice">{range.note}</p>}

      {range && !startLoaded && (
        <Skeleton rows={3} variant="cards" label="Loading forecast" />
      )}

      {/* With figures to show, the control sits under the projected balance. */}
      {result && result.status !== "ok" && startControl}

      <p className="pl-sr-only" role="status" aria-live="polite">
        {announcement}
      </p>

      {result?.status === "empty" && (
        <EmptyState
          icon={<TrendingUp size={28} />}
          title="Nothing to forecast yet"
          hint="Add transactions, pending payments with an expected date, or recurring entries. The forecast only uses records you have entered."
        />
      )}

      {result && result.status === "ok" && (
        <>
          {overdue.length > 0 && (
            <div className="pl-card">
              <h3>Overdue, not received</h3>
              <ul className="pl-list">
                {overdue.map(item => (
                  <li key={item.id}>
                    <div>
                      <strong>{item.customerName || "Customer payment"}</strong>
                      <small>Was due {formatDate(item.expectedDate)}</small>
                    </div>
                    <span className="pl-out">{money(remainingAmount(item))}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <article className="pl-hero mx-card mx-card--hero mx-fade-in">
            <p className="pl-badge">Forecast, not a record</p>
            {result.startOverridden && (
              <p className="pl-badge pl-badge-custom">Starts from your amount</p>
            )}
            <span>Projected balance on {formatDate(result.window.to)}</span>
            <strong
              key={popKey}
              className={heroAmountClass(
                moneyFromPaise(result.closingPaise),
                popKey > 0 && !reduced
              )}
            >
              <MoneyText text={moneyFromPaise(result.closingPaise)} />
            </strong>

            {result.closingPaise < 0 && (
              <p className="pl-below">
                <AlertTriangle size={16} aria-hidden="true" />
                Below zero on this date
              </p>
            )}

            <dl>
              <div>
                <dt>Start of period</dt>
                <dd>
                  <MoneyText text={moneyFromPaise(result.openingPaise)} />
                </dd>
              </div>

              <div>
                <dt>Expected in</dt>
                <dd>
                  +<MoneyText text={moneyFromPaise(result.incomePaise)} />
                </dd>
              </div>

              <div>
                <dt>Scheduled out</dt>
                <dd>
                  -<MoneyText text={moneyFromPaise(result.expensesPaise)} />
                </dd>
              </div>
            </dl>

            {showEstimate && (
              <p className="pl-estimate">
                With your usual spending (estimate):{" "}
                {moneyFromPaise(result.closingWithEstimatePaise)}
              </p>
            )}
          </article>

          {startControl}

          {result.warnings.length > 0 ? (
            <div className="pl-card">
              <h3>Warnings</h3>

              <ul className="pl-warnings">
                {result.warnings.map(warning => (
                  <WarningRow key={warning.id} warning={warning} />
                ))}
              </ul>
            </div>
          ) : (
            <p className="pl-muted pl-nowarn">No warnings for this period.</p>
          )}

          <div className="pl-card pl-main-chart">
            <h3>Daily projected balance</h3>

            <ul className="pl-legend" aria-label="Legend">
              <li>
                <span className="pl-swatch pl-swatch-known" aria-hidden="true" />
                Known items
              </li>
              {showEstimate && (
                <li>
                  <span className="pl-swatch pl-swatch-estimate" aria-hidden="true" />
                  With usual spending (estimate)
                </li>
              )}
            </ul>

            <div className="pl-chart" role="img" aria-label={chartSummary}>
              <ChartBoundary>
                <Suspense fallback={<ChartSkeleton label="Loading balance chart" />}>
                  <ForecastBalanceChart
                    data={balanceData}
                    showEstimate={showEstimate}
                    animate={!reduced}
                    formatMoney={money}
                    formatCompact={compact}
                    formatShortDate={shortDate}
                    formatLongDate={formatDate}
                  />
                </Suspense>
              </ChartBoundary>
            </div>

            {result.estimate.available ? (
              <label className="pl-check">
                <input
                  type="checkbox"
                  checked={withEstimate}
                  onChange={event => setWithEstimate(event.target.checked)}
                />
                Include my usual spending (estimate of{" "}
                {moneyFromPaise(result.estimate.dailyPaise)} a day)
              </label>
            ) : (
              <p className="pl-muted">
                Usual spending estimate: {result.estimate.reason}
              </p>
            )}

            <details className="pl-chart-table">
              <summary>View as table</summary>
              <table>
                <caption className="pl-sr-only">
                  Projected balance on the days it changes
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Known balance</th>
                    {showEstimate && <th scope="col">With estimate</th>}
                  </tr>
                </thead>
                <tbody>
                  {changeRows.rows.map(row => (
                    <tr key={row.date}>
                      <th scope="row">{formatDate(row.date)}</th>
                      <td>{moneyFromPaise(row.balancePaise)}</td>
                      {showEstimate && (
                        <td>{moneyFromPaise(row.balanceWithEstimatePaise)}</td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
              {changeRows.hidden > 0 && (
                <p className="pl-muted">
                  and {changeRows.hidden} more days when the balance changes
                </p>
              )}
            </details>
          </div>

          <ForecastDetails result={result} startPaise={startPaise} />
        </>
      )}
    </section>
  );
}
