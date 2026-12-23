import { lazy, memo, Suspense, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Info, TrendingUp } from "lucide-react";
import EmptyState from "./EmptyState";
import ChartBoundary from "./ChartBoundary";
import ChartSkeleton from "./ChartSkeleton";
import Skeleton from "./Skeleton";
import MoneyText from "./MoneyText";
import PlannerStartControl from "./PlannerStartControl";
import {
  buildForecast,
  forecastWindow,
  type Bucket,
  type ForecastInput,
  type ForecastItem,
  type ForecastPeriod,
  type ForecastWarning
} from "../services/forecast";
import { formatDate, money, moneyFromPaise } from "../services/format";
import { fromPaise } from "../services/money";
import { addDays } from "../services/recurrence";
import {
  balanceChangeRows,
  flowBarWidths,
  visibleBuckets
} from "../services/forecastView";
import { useMotion } from "../services/motionPref";
import { useToday } from "../hooks/useToday";
import {
  loadPlannerStart,
  savePlannerStart,
  type PlannerStart
} from "../services/plannerStart";

const PERIODS: { id: ForecastPeriod; label: string }[] = [
  { id: "7d", label: "7 days" },
  { id: "30d", label: "30 days" },
  { id: "90d", label: "90 days" },
  { id: "6m", label: "6 months" },
  { id: "custom", label: "Custom" }
];

// Loaded on demand so the chart library is not part of the first download.
const ForecastBalanceChart = lazy(() => import("./ForecastBalanceChart"));

const compact = (value: number): string => {
  const size = Math.abs(value);
  const sign = value < 0 ? "-" : "";

  if (size >= 10_000_000) return `${sign}${(size / 10_000_000).toFixed(1)}Cr`;
  if (size >= 100_000) return `${sign}${(size / 100_000).toFixed(1)}L`;
  if (size >= 1_000) return `${sign}${(size / 1_000).toFixed(0)}k`;

  return `${value}`;
};

const shortDate = (value: string): string =>
  new Date(`${value}T00:00:00`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short"
  });

const bucketLabel = (bucket: Bucket): string =>
  bucket.granularity === "week"
    ? shortDate(bucket.label)
    : new Date(`${bucket.label}-01T00:00:00`).toLocaleDateString("en-IN", {
        month: "short",
        year: "2-digit"
      });

/**
 * Class for the big balance. A very long amount (crores) gets a smaller size
 * so it stays on one line on a narrow phone. Display only.
 */
const heroAmountClass = (text: string, pop: boolean): string =>
  ["pl-hero-amount", text.length > 12 ? "pl-hero-amount--long" : "", pop ? "pl-pop" : ""]
    .filter(Boolean)
    .join(" ");

const KIND_LABEL: Record<ForecastItem["kind"], string> = {
  receipt: "Expected receipt",
  recurring_income: "Recurring income",
  recurring_expense: "Recurring payment"
};

function WarningRow({ warning }: { warning: ForecastWarning }) {
  const Icon = warning.severity === "info" ? Info : AlertTriangle;

  return (
    <li className={`pl-warning pl-sev-${warning.severity}`}>
      <Icon size={18} aria-hidden="true" />

      <div>
        <strong>{warning.title}</strong>
        <p>{warning.message}</p>
        <small>How this was worked out: {warning.basis}</small>
      </div>
    </li>
  );
}

const LIST_PREVIEW = 12;

const ItemList = memo(function ItemList({
  items,
  empty
}: {
  items: ForecastItem[];
  empty: string;
}) {
  const [all, setAll] = useState(false);

  if (items.length === 0) return <p className="pl-muted">{empty}</p>;

  const extra = items.length - LIST_PREVIEW;
  const shown = all ? items : items.slice(0, LIST_PREVIEW);

  return (
    <>
      <ul className="pl-list">
        {shown.map(item => (
          <li key={item.id}>
            <div>
              <strong>{item.label}</strong>
              <small>
                {KIND_LABEL[item.kind]} · {formatDate(item.date)}
                {item.dueDate ? ` (was due ${formatDate(item.dueDate)})` : ""}
              </small>
            </div>

            <span className={item.direction === "in" ? "pl-in" : "pl-out"}>
              {item.direction === "in" ? "+" : "-"}
              {moneyFromPaise(item.amountPaise)}
            </span>
          </li>
        ))}
      </ul>

      {extra > 0 && (
        <button
          type="button"
          className="pl-more"
          aria-expanded={all}
          onClick={() => setAll(value => !value)}
        >
          {all ? "Show fewer" : `Show all ${items.length} (${extra} more)`}
        </button>
      )}
    </>
  );
});

export default function Forecast(props: ForecastInput) {
  const {
    transactions,
    pendingPayments,
    recurringEntries,
    cashDistributions,
    deletedTransactionIds
  } = props;

  const today = useToday();
  const { reduced } = useMotion();
  const [period, setPeriod] = useState<ForecastPeriod>("30d");
  const [customFrom, setCustomFrom] = useState(today);
  const [customTo, setCustomTo] = useState(() => addDays(today, 29));
  const [withEstimate, setWithEstimate] = useState(false);
  const [start, setStart] = useState<PlannerStart | null>(null);
  // The saved starting amount is read from the device. Until it has been read,
  // the forecast is not drawn, so the big balance never jumps from one amount
  // to another.
  const [startLoaded, setStartLoaded] = useState(false);
  const [undoStart, setUndoStart] = useState<PlannerStart | null>(null);
  const [popKey, setPopKey] = useState(0);
  const [announcement, setAnnouncement] = useState("");

  const startPaise = start?.paise ?? null;

  useEffect(() => {
    let alive = true;

    void loadPlannerStart().then(saved => {
      if (!alive) return;

      if (saved) setStart(saved);
      setStartLoaded(true);
    });

    return () => {
      alive = false;
    };
  }, []);

  // The "back to recorded balance" undo is only offered for a few seconds.
  useEffect(() => {
    if (!undoStart) return;

    const timer = window.setTimeout(() => setUndoStart(null), 8000);

    return () => window.clearTimeout(timer);
  }, [undoStart]);

  const range = useMemo(
    () => forecastWindow(period, today, { from: customFrom, to: customTo }),
    [period, today, customFrom, customTo]
  );

  const result = useMemo(
    () =>
      range && startLoaded
        ? buildForecast(
            {
              transactions,
              pendingPayments,
              recurringEntries,
              cashDistributions,
              deletedTransactionIds
            },
            { window: range, today, startingBalancePaise: startPaise }
          )
        : null,
    [
      range,
      startLoaded,
      today,
      startPaise,
      transactions,
      pendingPayments,
      recurringEntries,
      cashDistributions,
      deletedTransactionIds
    ]
  );

  const showEstimate = withEstimate && !!result?.estimate.available;

  const balanceData = useMemo(
    () =>
      (result?.rows ?? []).map(row => ({
        date: row.date,
        known: fromPaise(row.balancePaise),
        estimate: fromPaise(row.balanceWithEstimatePaise)
      })),
    [result]
  );

  const flowBars = useMemo(() => flowBarWidths(result?.buckets ?? []), [result]);

  const flowShown = useMemo(() => visibleBuckets(result?.buckets ?? []), [result]);

  const changeRows = useMemo(() => balanceChangeRows(result?.rows ?? []), [result]);

  const choosePeriod = (item: { id: ForecastPeriod; label: string }) => {
    if (item.id === period) return;

    setPeriod(item.id);
    setAnnouncement(`Showing ${item.label}.`);
  };

  const settle = (next: PlannerStart | null, message: string) => {
    setStart(next);
    setPopKey(key => key + 1);
    setAnnouncement(message);
    void savePlannerStart(next);
  };

  const applyStart = (paise: number) => {
    if (!result) return;

    setUndoStart(null);
    settle(
      { paise, setOn: today },
      `Forecast now starts from ${moneyFromPaise(paise)}. Projected balance on ${formatDate(result.window.to)}: ${moneyFromPaise(result.closingPaise + paise - result.currentBalancePaise)}.`
    );
  };

  const resetStart = () => {
    setUndoStart(start);
    settle(null, "Forecast now starts from your recorded balance.");
  };

  const undoReset = () => {
    if (!undoStart) return;

    settle(undoStart, `Forecast starts from ${moneyFromPaise(undoStart.paise)} again.`);
    setUndoStart(null);
  };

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
                No transactions were recorded in the {result.window.days} days before
                today.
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
              + expected receipts (remaining amount of pending payments with an expected
              date) - recurring payments not yet recorded. Received money only changes
              your balance when you record it. Paid and cancelled payments, and recurring
              entries already recorded, are left out. Spending you have not scheduled is
              not included.
            </p>
          </details>
        </>
      )}
    </section>
  );
}
