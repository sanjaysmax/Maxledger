import { useMemo } from "react";
import type { buildForecast } from "../../services/planner/forecast";
import { bucketLabel } from "../../services/planner/forecastLabels";
import { flowBarWidths, visibleBuckets } from "../../services/planner/forecastView";
import { formatDate, moneyFromPaise } from "../../services/money/format";
import { ItemList } from "./ForecastLists";
import MoneyText from "../shared/MoneyText";

interface Props {
  result: ReturnType<typeof buildForecast>;
  /** The custom starting amount, or null when the recorded balance is used. */
  startPaise: number | null;
}

/** Everything under the chart: totals, money in and out, what is coming up. */
export default function ForecastDetails({ result, startPaise }: Props) {
  const flowBars = useMemo(() => flowBarWidths(result.buckets), [result]);

  const flowShown = useMemo(() => visibleBuckets(result.buckets), [result]);

  return (
    <>
      <dl className="pl-stats">
        <div>
          <dt>Customer receipts expected</dt>
          <dd>
            <MoneyText text={moneyFromPaise(result.receiptsPaise)} />
          </dd>
          <dd className="pl-stat-note">
            <small>Not part of your balance until received</small>
          </dd>
        </div>

        <div>
          <dt>Lowest projected balance</dt>
          <dd>
            <MoneyText text={moneyFromPaise(result.lowest.balancePaise)} />
          </dd>
          <dd className="pl-stat-note">
            <small>On {formatDate(result.lowest.date)}</small>
          </dd>
        </div>
      </dl>

      <div className="pl-card">
        <h3>Expected income and payments</h3>

        <ul className="pl-flow">
          {flowShown.items.map(({ bucket, index }) => (
            <li key={bucket.label}>
              <span className="pl-flow-name">{bucketLabel(bucket)}</span>

              <span className="pl-flow-bars" aria-hidden="true">
                <span
                  className="pl-flow-in"
                  style={{ width: `${flowBars[index]?.incomePct ?? 0}%` }}
                />
                <span
                  className="pl-flow-out"
                  style={{ width: `${flowBars[index]?.expensePct ?? 0}%` }}
                />
              </span>

              <span className="pl-flow-nums">
                <span>In +{moneyFromPaise(bucket.incomePaise)}</span>
                <span>Out -{moneyFromPaise(bucket.expensePaise)}</span>
              </span>
            </li>
          ))}
        </ul>

        {flowShown.items.length === 0 && (
          <p className="pl-muted">Nothing is expected in or out in this period.</p>
        )}

        {flowShown.hidden > 0 && flowShown.items.length > 0 && (
          <p className="pl-muted">
            {flowShown.hidden} {flowShown.hidden === 1 ? "period" : "periods"} with
            nothing expected {flowShown.hidden === 1 ? "is" : "are"} not shown.
          </p>
        )}
      </div>

      {result.window.days > 35 && (
        <div className="pl-card">
          <h3>Projected balance by month</h3>

          <ul className="pl-list">
            {result.monthEnd.map(month => (
              <li key={month.label}>
                <div>
                  <strong>{bucketLabel(month)}</strong>
                  <small>
                    In +{moneyFromPaise(month.incomePaise)} · Out -
                    {moneyFromPaise(month.expensePaise)}
                  </small>
                </div>

                <span className={month.endBalancePaise < 0 ? "pl-out" : ""}>
                  {moneyFromPaise(month.endBalancePaise)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="pl-card pl-coming">
        <h3>Coming up</h3>

        <h4>Payments</h4>
        <ItemList
          items={result.upcomingBills}
          empty="No recurring payments are scheduled in this period."
        />

        <h4>Customer receipts</h4>
        <ItemList
          items={result.expectedReceipts}
          empty="No dated customer receipts fall in this period."
        />
      </div>

      <details className="pl-card pl-fold">
        <summary>Actual compared with forecast</summary>

        {result.comparison.actual.hasData ? (
          <dl className="pl-compare">
            <div>
              <dt>
                Actual, {formatDate(result.comparison.actual.from)} to{" "}
                {formatDate(result.comparison.actual.to)}
              </dt>
              <dd>
                Net {moneyFromPaise(result.comparison.actual.netPaise)} (in{" "}
                {moneyFromPaise(result.comparison.actual.incomePaise)}, out{" "}
                {moneyFromPaise(result.comparison.actual.expensePaise)})
              </dd>
            </div>

            <div>
              <dt>
                Forecast, {formatDate(result.window.from)} to{" "}
                {formatDate(result.window.to)}
              </dt>
              <dd>
                Net {moneyFromPaise(result.comparison.forecastNetPaise)} (known items
                only)
              </dd>
            </div>
          </dl>
        ) : (
          <p className="pl-muted">
            No transactions were recorded in the {result.window.days} days before today.
          </p>
        )}

        <p className="pl-muted">
          The forecast lists only dated receipts and recurring payments, so it will
          usually look smaller than actual spending.
        </p>
      </details>

      <details className="pl-card pl-fold pl-method">
        <summary>How this forecast works</summary>

        <p>
          {startPaise !== null
            ? "Your custom starting amount"
            : "Balance today (all recorded transactions)"}{" "}
          + expected receipts (remaining amount of pending payments with an expected date)
          - recurring payments not yet recorded. Received money only changes your balance
          when you record it. Paid and cancelled payments, and recurring entries already
          recorded, are left out. Spending you have not scheduled is not included.
        </p>
      </details>
    </>
  );
}
