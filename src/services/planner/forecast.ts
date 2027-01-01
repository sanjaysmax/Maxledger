/**
 * Cash-flow forecast. Pure functions: no storage, no screens, no clock.
 *
 *   Opening balance (actual, all recorded transactions - same as Home)
 *   + expected receipts (pending payments with an expected date)
 *   - scheduled payments (active recurring entries not yet created)
 *   = forecast closing balance
 *
 * Rules that keep it honest:
 * - Everything is whole paise inside this file; money.ts does the rounding.
 * - Expected receipts never change the actual balance. Only recorded
 *   transactions do.
 * - Paid and cancelled payments are excluded; only the REMAINING amount of a
 *   part-paid payment is expected.
 * - A recurring occurrence that already has a transaction (or was deleted on
 *   purpose) is skipped, so nothing is counted twice.
 * - Receipts with no date, or a date already past, are listed but NOT
 *   forecast: guessing when they arrive would be misleading.
 * - "Usual spending" is a separate, optional estimate, never mixed in.
 */
import { daysBetween } from "../dates/dates";
import { eventPending } from "../cash/distributionMath";
import { money as formatRupees } from "../money/format";
import { fromPaise, toPaise } from "../money/money";
import { addDays, addMonths, isRealDate } from "./recurrence";
import { calculateTotals } from "../money/totals";

export type ForecastPeriod = "7d" | "30d" | "90d" | "6m" | "custom";
import {
  collectItems,
  estimateUsualSpending,
  monthlyExpenseBaseline,
  MAX_FORECAST_DAYS,
  type EstimateInfo,
  type ForecastInput,
  type ForecastItem,
  type ReceivableGroup
} from "./forecastItems";

export {
  estimateUsualSpending,
  MAX_FORECAST_DAYS,
  MIN_HISTORY_DAYS,
  MIN_HISTORY_EXPENSES
} from "./forecastItems";
export type {
  EstimateInfo,
  ForecastInput,
  ForecastItem,
  ForecastItemKind,
  ReceivableGroup
} from "./forecastItems";

/** One single payment at or above this share of the balance is flagged. */
const HIGH_PAYMENT_SHARE = 4; // balance / payment <= 4  => payment is 25% or more

const fmt = (paise: number): string => formatRupees(fromPaise(paise));

/* ---------------------------------------------------------------- window */

export interface ForecastWindow {
  from: string;
  to: string;
  /** Number of days from `from` to `to`, both included. */
  days: number;
  /** Plain-language note when the asked range had to be adjusted. */
  note?: string;
}

/** The dates a period covers, starting today. Null when a custom range is unusable. */
export function forecastWindow(
  period: ForecastPeriod,
  today: string,
  custom?: { from: string; to: string }
): ForecastWindow | null {
  const limit = addDays(today, MAX_FORECAST_DAYS);

  if (period !== "custom") {
    const to =
      period === "7d"
        ? addDays(today, 6)
        : period === "30d"
          ? addDays(today, 29)
          : period === "90d"
            ? addDays(today, 89)
            : addDays(addMonths(today, 6), -1);

    return { from: today, to, days: daysBetween(today, to) + 1 };
  }

  if (!custom || !isRealDate(custom.from) || !isRealDate(custom.to)) return null;

  const notes: string[] = [];
  let from = custom.from;
  let to = custom.to;

  if (from < today) {
    from = today;
    notes.push("The forecast starts today, so the start date was moved to today.");
  }

  if (to > limit) {
    to = limit;
    notes.push("Forecasts stop about two years ahead, so the end date was shortened.");
  }

  if (to < from) return null;

  return {
    from,
    to,
    days: daysBetween(from, to) + 1,
    ...(notes.length > 0 ? { note: notes.join(" ") } : {})
  };
}

/* ---------------------------------------------------------------- result */

export interface DayRow {
  date: string;
  inPaise: number;
  outPaise: number;
  /** Known items only. */
  balancePaise: number;
  /** Known items minus the usual-spending estimate. */
  balanceWithEstimatePaise: number;
}

export interface Bucket {
  /** First day of a week (YYYY-MM-DD) or the month (YYYY-MM). */
  label: string;
  granularity: "week" | "month";
  incomePaise: number;
  expensePaise: number;
  endBalancePaise: number;
}

export interface LowPoint {
  date: string;
  balancePaise: number;
}

export interface ForecastWarning {
  id: string;
  severity: "critical" | "warning" | "info";
  title: string;
  message: string;
  /** How the number was worked out, in plain words. */
  basis: string;
}

export interface ActualComparison {
  from: string;
  to: string;
  incomePaise: number;
  expensePaise: number;
  netPaise: number;
  hasData: boolean;
}

export interface ForecastResult {
  window: ForecastWindow;
  /** "empty" when there is nothing recorded to forecast from. */
  status: "empty" | "ok";
  /** Balance the forecast starts from: the custom starting amount if one is set, else the actual balance. */
  currentBalancePaise: number;
  /** Actual balance today: all recorded transactions. Never changed by a custom starting amount. */
  actualBalancePaise: number;
  /** True when the forecast starts from a custom amount instead of the actual balance. */
  startOverridden: boolean;
  /** Projected balance at the start of the window. Equals current when it starts today. */
  openingPaise: number;
  incomePaise: number;
  expensesPaise: number;
  closingPaise: number;
  receiptsPaise: number;
  recurringIncomePaise: number;
  recurringExpensesPaise: number;
  items: ForecastItem[];
  upcomingBills: ForecastItem[];
  expectedReceipts: ForecastItem[];
  rows: DayRow[];
  lowest: LowPoint;
  lowestWithEstimate: LowPoint;
  buckets: Bucket[];
  monthEnd: Bucket[];
  overdueReceivables: ReceivableGroup;
  undatedReceivables: ReceivableGroup;
  teamObligations: { eventCount: number; unpaidPaise: number };
  /** Recurring occurrences already due but not yet created. */
  lateRecurringCount: number;
  estimate: EstimateInfo;
  estimatedSpendPaise: number;
  closingWithEstimatePaise: number;
  comparison: { actual: ActualComparison; forecastNetPaise: number };
  warnings: ForecastWarning[];
}

function lowPoint(rows: readonly DayRow[], pick: (row: DayRow) => number): LowPoint {
  let best = rows[0];

  for (const row of rows) if (pick(row) < pick(best)) best = row;

  return { date: best.date, balancePaise: pick(best) };
}

function makeBuckets(
  rows: readonly DayRow[],
  days: number
): { buckets: Bucket[]; monthEnd: Bucket[] } {
  const group = (
    keyOf: (row: DayRow, index: number) => string,
    granularity: Bucket["granularity"]
  ): Bucket[] => {
    const map = new Map<string, Bucket>();

    rows.forEach((row, index) => {
      const key = keyOf(row, index);
      const bucket = map.get(key) ?? {
        label: key,
        granularity,
        incomePaise: 0,
        expensePaise: 0,
        endBalancePaise: row.balancePaise
      };

      bucket.incomePaise += row.inPaise;
      bucket.expensePaise += row.outPaise;
      bucket.endBalancePaise = row.balancePaise;
      map.set(key, bucket);
    });

    return [...map.values()];
  };

  const monthEnd = group(row => row.date.slice(0, 7), "month");
  const weekly = group(
    (_row, index) => addDays(rows[0].date, Math.floor(index / 7) * 7),
    "week"
  );

  return { buckets: days <= 35 ? weekly : monthEnd, monthEnd };
}

function buildWarnings(args: {
  result: Omit<ForecastResult, "warnings">;
  cumulativeAt: (date: string) => { inPaise: number; outPaise: number };
  expenseBaseline: { averagePaise: number; months: number };
}): ForecastWarning[] {
  const { result, cumulativeAt, expenseBaseline } = args;
  const warnings: ForecastWarning[] = [];
  const { lowest, openingPaise, window } = result;

  if (lowest.balancePaise < 0) {
    const upTo = cumulativeAt(lowest.date);

    warnings.push({
      id: "negative-balance",
      severity: "critical",
      title: "Balance may go below zero",
      message: `The lowest projected balance is ${fmt(lowest.balancePaise)} on ${lowest.date}.`,
      basis: `${result.startOverridden ? "Your custom starting amount" : "Balance today"} ${fmt(result.currentBalancePaise)} + expected receipts ${fmt(upTo.inPaise)} - scheduled payments ${fmt(upTo.outPaise)}, counted up to ${lowest.date}. Only dated receipts and recurring entries are included.`
    });
  } else if (
    result.expensesPaise > 0 &&
    lowest.balancePaise * 10 < result.expensesPaise
  ) {
    warnings.push({
      id: "thin-cushion",
      severity: "warning",
      title: "Very little cash left at the lowest point",
      message: `The lowest projected balance is ${fmt(lowest.balancePaise)} on ${lowest.date}, which is under a tenth of the ${fmt(result.expensesPaise)} you have scheduled to pay.`,
      basis: `Lowest projected balance ${fmt(lowest.balancePaise)} compared with scheduled payments of ${fmt(result.expensesPaise)} in this period.`
    });
  }

  if (
    result.estimate.available &&
    result.lowestWithEstimate.balancePaise < 0 &&
    lowest.balancePaise >= 0
  ) {
    warnings.push({
      id: "negative-with-estimate",
      severity: "warning",
      title: "Usual spending could take you below zero",
      message: `If you keep spending as usual, the balance could reach ${fmt(result.lowestWithEstimate.balancePaise)} on ${result.lowestWithEstimate.date}. This is an estimate, not a record.`,
      basis: `Usual spending is ${fmt(result.estimate.dailyPaise)} a day: ${result.estimate.basisCount} everyday expenses over ${result.estimate.basisDays} days, not counting recurring entries.`
    });
  }

  const big = result.upcomingBills
    .filter(
      item => openingPaise > 0 && item.amountPaise * HIGH_PAYMENT_SHARE >= openingPaise
    )
    .sort((a, b) => b.amountPaise - a.amountPaise)
    .slice(0, 3);

  for (const item of big) {
    warnings.push({
      id: `high-payment-${item.id}`,
      severity: "warning",
      title: "Large payment coming up",
      message: `${item.label} for ${fmt(item.amountPaise)} is due ${item.date}.`,
      basis: `This one payment is ${Math.round((item.amountPaise / openingPaise) * 100)}% of the ${fmt(openingPaise)} balance at the start of the period. The flag starts at 25%.`
    });
  }

  if (result.overdueReceivables.count > 0) {
    const group = result.overdueReceivables;

    warnings.push({
      id: "receipts-late",
      severity: "warning",
      title: "Expected income is late",
      message: `${group.count} customer ${group.count === 1 ? "payment is" : "payments are"} past the expected date: ${fmt(group.totalPaise)} still to collect.`,
      basis:
        "Their expected date is before today. They are NOT counted in the forecast, because the real arrival date is unknown."
    });
  }

  if (result.lateRecurringCount > 0) {
    warnings.push({
      id: "recurring-late",
      severity: "info",
      title: "Recurring entries already due",
      message: `${result.lateRecurringCount} recurring ${result.lateRecurringCount === 1 ? "entry is" : "entries are"} due but not yet recorded. They are counted today.`,
      basis:
        "Recurring entries whose due date has passed and that have no transaction yet. Confirm them in Budgets to record them."
    });
  }

  const typical = Math.round((expenseBaseline.averagePaise * window.days) / 30.4);

  if (
    expenseBaseline.months >= 2 &&
    typical > 0 &&
    result.expensesPaise > typical * 1.5
  ) {
    warnings.push({
      id: "high-expenses",
      severity: "warning",
      title: "Scheduled payments are higher than usual",
      message: `${fmt(result.expensesPaise)} is scheduled, compared with about ${fmt(typical)} of spending for a period this long.`,
      basis: `Your average monthly spending over the last ${expenseBaseline.months} full months was ${fmt(expenseBaseline.averagePaise)}, scaled to ${window.days} days. The flag starts at 1.5 times that.`
    });
  }

  if (result.undatedReceivables.count > 0) {
    warnings.push({
      id: "receipts-undated",
      severity: "info",
      title: "Some pending payments have no date",
      message: `${result.undatedReceivables.count} pending ${result.undatedReceivables.count === 1 ? "payment" : "payments"} worth ${fmt(result.undatedReceivables.totalPaise)} have no expected date, so they are not in the forecast.`,
      basis: "Add an expected date in Pending to include them."
    });
  }

  if (result.teamObligations.unpaidPaise > 0) {
    warnings.push({
      id: "team-undated",
      severity: "info",
      title: "Unpaid team amounts are not forecast",
      message: `${fmt(result.teamObligations.unpaidPaise)} is still to pay across ${result.teamObligations.eventCount} ${result.teamObligations.eventCount === 1 ? "event" : "events"}. Team payments have no due date.`,
      basis:
        "Remaining allocation minus payments recorded, summed over all cash distribution events."
    });
  }

  const rank = { critical: 0, warning: 1, info: 2 } as const;

  return warnings.sort((a, b) => rank[a.severity] - rank[b.severity]);
}

export interface ForecastOptions {
  window: ForecastWindow;
  today: string;
  /**
   * Optional what-if starting balance in paise. When set, the forecast starts
   * from it instead of the recorded balance. Records are never changed.
   */
  startingBalancePaise?: number | null;
}

/** Builds the full forecast for one window. */
export function buildForecast(
  input: ForecastInput,
  options: ForecastOptions
): ForecastResult {
  const { window, today } = options;
  const transactions = input.transactions ?? [];

  const actualBalancePaise = toPaise(calculateTotals(transactions).savings);
  const startOverridden =
    typeof options.startingBalancePaise === "number" &&
    Number.isFinite(options.startingBalancePaise);
  const currentBalancePaise = startOverridden
    ? (options.startingBalancePaise as number)
    : actualBalancePaise;
  const collected = collectItems(input, today, window.to);
  const estimate = estimateUsualSpending(transactions, today);
  const dailyEstimate = estimate.available ? estimate.dailyPaise : 0;

  // Day-by-day from today, so a window that starts later still knows what
  // happens before it.
  const byDay = new Map<string, { inPaise: number; outPaise: number }>();

  for (const item of collected.items) {
    const day = byDay.get(item.date) ?? { inPaise: 0, outPaise: 0 };

    if (item.direction === "in") day.inPaise += item.amountPaise;
    else day.outPaise += item.amountPaise;

    byDay.set(item.date, day);
  }

  const total = daysBetween(today, window.to) + 1;
  const all: DayRow[] = [];
  let balance = currentBalancePaise;
  let withEstimate = currentBalancePaise;

  for (let offset = 0; offset < total; offset += 1) {
    const date = addDays(today, offset);
    const day = byDay.get(date) ?? { inPaise: 0, outPaise: 0 };
    const spend = offset > 0 ? dailyEstimate : 0;

    balance += day.inPaise - day.outPaise;
    withEstimate += day.inPaise - day.outPaise - spend;
    all.push({
      date,
      inPaise: day.inPaise,
      outPaise: day.outPaise,
      balancePaise: balance,
      balanceWithEstimatePaise: withEstimate
    });
  }

  const startIndex = daysBetween(today, window.from);
  const rows = all.slice(startIndex);
  const openingPaise =
    startIndex === 0 ? currentBalancePaise : all[startIndex - 1].balancePaise;

  const items = collected.items.filter(
    item => item.date >= window.from && item.date <= window.to
  );
  const sum = (pick: (item: ForecastItem) => boolean) =>
    items.filter(pick).reduce((acc, item) => acc + item.amountPaise, 0);

  const receiptsPaise = sum(item => item.kind === "receipt");
  const recurringIncomePaise = sum(item => item.kind === "recurring_income");
  const recurringExpensesPaise = sum(item => item.kind === "recurring_expense");
  const incomePaise = receiptsPaise + recurringIncomePaise;
  const expensesPaise = recurringExpensesPaise;
  const closingPaise = openingPaise + incomePaise - expensesPaise;

  // Read from the last day, so spending before a later start is counted too.
  const closingWithEstimatePaise = rows[rows.length - 1].balanceWithEstimatePaise;
  const estimatedSpendPaise = closingPaise - closingWithEstimatePaise;
  const { buckets, monthEnd } = makeBuckets(rows, window.days);

  const actualFrom = addDays(today, -window.days);
  const actualTo = addDays(today, -1);
  const previous = transactions.filter(
    item => isRealDate(item.date) && item.date >= actualFrom && item.date <= actualTo
  );
  const previousTotals = calculateTotals(previous);

  const events = (input.cashDistributions ?? [])
    .map(event => toPaise(eventPending(event)))
    .filter(value => value > 0);

  const partial: Omit<ForecastResult, "warnings"> = {
    window,
    status:
      transactions.length === 0 &&
      (input.pendingPayments ?? []).length === 0 &&
      (input.recurringEntries ?? []).length === 0
        ? "empty"
        : "ok",
    currentBalancePaise,
    actualBalancePaise,
    startOverridden,
    openingPaise,
    incomePaise,
    expensesPaise,
    closingPaise,
    receiptsPaise,
    recurringIncomePaise,
    recurringExpensesPaise,
    items,
    upcomingBills: items.filter(item => item.direction === "out"),
    expectedReceipts: items.filter(item => item.kind === "receipt"),
    rows,
    lowest: lowPoint(rows, row => row.balancePaise),
    lowestWithEstimate: lowPoint(rows, row => row.balanceWithEstimatePaise),
    buckets,
    monthEnd,
    overdueReceivables: collected.overdueReceivables,
    undatedReceivables: collected.undatedReceivables,
    teamObligations: {
      eventCount: events.length,
      unpaidPaise: events.reduce((a, b) => a + b, 0)
    },
    lateRecurringCount: collected.items.filter(item => item.dueDate !== undefined).length,
    estimate,
    estimatedSpendPaise,
    closingWithEstimatePaise,
    comparison: {
      actual: {
        from: actualFrom,
        to: actualTo,
        incomePaise: toPaise(previousTotals.income),
        expensePaise: toPaise(previousTotals.expenses),
        netPaise: toPaise(previousTotals.savings),
        hasData: previous.length > 0
      },
      forecastNetPaise: incomePaise - expensesPaise
    }
  };

  const cumulativeAt = (date: string) => {
    let inPaise = 0;
    let outPaise = 0;

    for (const row of all) {
      if (row.date > date) break;

      inPaise += row.inPaise;
      outPaise += row.outPaise;
    }

    return { inPaise, outPaise };
  };

  return {
    ...partial,
    warnings: buildWarnings({
      result: partial,
      cumulativeAt,
      expenseBaseline: monthlyExpenseBaseline(transactions, today)
    })
  };
}
