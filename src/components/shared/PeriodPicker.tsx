import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  monthKey,
  shiftMonthKey,
  type AnalyticsPeriod,
  type ReportMode
} from "../../services/insights/analyticsPeriod";

interface Props {
  period: AnalyticsPeriod;
  /** Years offered in the yearly picker, newest first. */
  years: number[];
  onPeriodChange: (period: AnalyticsPeriod) => void;
  /** Extra classes, such as the entrance animation. */
  className?: string;
}

const MODES: { mode: ReportMode; label: string }[] = [
  { mode: "monthly", label: "Monthly" },
  { mode: "yearly", label: "Yearly" },
  { mode: "custom", label: "Custom" }
];

/** Period type switch plus the month, year or date-range controls for it. */
export default function PeriodPicker({
  period,
  years,
  onPeriodChange,
  className = ""
}: Props) {
  const { mode, month: selectedMonth, year: selectedYear, from, to } = period;

  // Read fresh on every render, so a screen left open past midnight still
  // knows which month is "now".
  const isCurrentMonth = selectedMonth >= monthKey(new Date());

  // Step the chosen month back or forward. A cleared month input is ignored.
  const shiftMonth = (delta: number) => {
    const next = shiftMonthKey(selectedMonth, delta);

    if (next) onPeriodChange({ ...period, month: next });
  };

  return (
    <section
      className={`analytics-panel an-period${className ? ` ${className}` : ""}`}
      aria-label="Report period"
    >
      <div className="filter-tabs" role="group" aria-label="Period type">
        {MODES.map(item => (
          <button
            key={item.mode}
            type="button"
            className={mode === item.mode ? "filter-active" : ""}
            aria-pressed={mode === item.mode}
            onClick={() => onPeriodChange({ ...period, mode: item.mode })}
          >
            {item.label}
          </button>
        ))}
      </div>

      {mode === "monthly" && (
        <div className="an-month-nav">
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => shiftMonth(-1)}
          >
            <ChevronLeft size={18} strokeWidth={1.5} aria-hidden="true" />
          </button>

          <label className="analytics-date-control">
            Select month
            <input
              type="month"
              value={selectedMonth}
              onChange={event => onPeriodChange({ ...period, month: event.target.value })}
            />
          </label>

          <button
            type="button"
            aria-label="Next month"
            disabled={isCurrentMonth}
            onClick={() => shiftMonth(1)}
          >
            <ChevronRight size={18} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      )}

      {mode === "yearly" && (
        <label className="analytics-date-control">
          Select year
          <select
            value={selectedYear}
            onChange={event => onPeriodChange({ ...period, year: event.target.value })}
          >
            {years.map(year => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>
        </label>
      )}

      {mode === "custom" && (
        <div className="analytics-custom-range">
          <label>
            From
            <input
              type="date"
              value={from}
              max={to || undefined}
              onChange={event => onPeriodChange({ ...period, from: event.target.value })}
            />
          </label>

          <label>
            To
            <input
              type="date"
              value={to}
              min={from || undefined}
              onChange={event => onPeriodChange({ ...period, to: event.target.value })}
            />
          </label>
        </div>
      )}
    </section>
  );
}
