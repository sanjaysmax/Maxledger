import { FileText } from "lucide-react";
import EmptyState from "./EmptyState";
import { money } from "../services/format";
import { sumMoney } from "../services/money";
import type { PeriodMode, PeriodRange } from "../services/periodRange";

export type ReportTab = "members" | "events";

/** One row of Team Reports: a member's totals across all events. */
export interface MemberReport {
  id: string;
  name: string;
  eventCount: number;
  allocated: number;
  paid: number;
  pending: number;
}

interface Props {
  reportTab: ReportTab;
  setReportTab: (value: ReportTab) => void;
  filteredMemberReports: MemberReport[];
  reportSearch: string;
  setReportSearch: (value: string) => void;
  periodMode: PeriodMode;
  setPeriodMode: (value: PeriodMode) => void;
  selectedDay: string;
  setSelectedDay: (value: string) => void;
  selectedMonth: string;
  setSelectedMonth: (value: string) => void;
  selectedYear: string;
  setSelectedYear: (value: string) => void;
  yearOptions: string[];
  customFrom: string;
  setCustomFrom: (value: string) => void;
  customTo: string;
  setCustomTo: (value: string) => void;
  periodRange: PeriodRange;
  periodSummary: { allocated: number; paid: number; pending: number; eventCount: number };
  periodPaymentCount: number;
}

/**
 * The Reports & Analytics section: Team Reports and Period Summary. It keeps no
 * state of its own.
 */
export default function CashReports({
  reportTab,
  setReportTab,
  filteredMemberReports,
  reportSearch,
  setReportSearch,
  periodMode,
  setPeriodMode,
  selectedDay,
  setSelectedDay,
  selectedMonth,
  setSelectedMonth,
  selectedYear,
  setSelectedYear,
  yearOptions,
  customFrom,
  setCustomFrom,
  customTo,
  setCustomTo,
  periodRange,
  periodSummary,
  periodPaymentCount
}: Props) {
  return (
    <section
      className="cash-section cash-report-shell"
      id="cash-reports"
      aria-labelledby="cash-reports-title"
    >
      <div className="cash-report-hero">
        <div>
          <div className="cash-report-eyebrow">✦ Insights dashboard</div>
          <h2 id="cash-reports-title">Reports &amp; Analytics</h2>
          <p>Understand team payouts, event performance and outstanding balances.</p>
        </div>
        <div className="cash-report-tabs">
          <button
            type="button"
            className={`cash-tab ${reportTab === "members" ? "active" : ""}`}
            onClick={() => setReportTab("members")}
          >
            Team Reports
          </button>
          <button
            type="button"
            className={`cash-tab ${reportTab === "events" ? "active" : ""}`}
            onClick={() => setReportTab("events")}
          >
            Period Summary
          </button>
        </div>
      </div>

      <div className="cash-report-body">
        {reportTab === "members" ? (
          <>
            <div className="cash-report-kpis">
              <div className="cash-report-kpi blue">
                <div className="cash-report-kpi-label">◈ TEAM MEMBERS</div>
                <strong>{filteredMemberReports.length}</strong>
                <small>Members matching your search</small>
              </div>
              <div className="cash-report-kpi violet">
                <div className="cash-report-kpi-label">▤ EVENTS ASSIGNED</div>
                <strong>
                  {filteredMemberReports.reduce(
                    (sum, person) => sum + person.eventCount,
                    0
                  )}
                </strong>
                <small>Total team event assignments</small>
              </div>
              <div className="cash-report-kpi green">
                <div className="cash-report-kpi-label">↗ TOTAL PAID</div>
                <strong>
                  {money(sumMoney(filteredMemberReports.map(person => person.paid)))}
                </strong>
                <small>Payments recorded for this team</small>
              </div>
              <div className="cash-report-kpi amber">
                <div className="cash-report-kpi-label">◷ OUTSTANDING</div>
                <strong>
                  {money(sumMoney(filteredMemberReports.map(person => person.pending)))}
                </strong>
                <small>Amount still to be paid</small>
              </div>
            </div>

            <div className="cash-report-toolbar">
              <div className="cash-report-toolbar-title">
                <h3>Team payment performance</h3>
                <p>Allocation, payment progress and outstanding amount by member.</p>
              </div>
              <input
                aria-label="Search team member in report"
                className="cash-input cash-report-search"
                placeholder="⌕  Search team member..."
                value={reportSearch}
                onChange={e => setReportSearch(e.target.value)}
              />
            </div>

            {filteredMemberReports.length === 0 ? (
              <EmptyState
                compact
                icon={<FileText size={18} strokeWidth={1.5} />}
                title="No report data found"
                hint="Try another search or add team members to your roster."
                actionLabel={reportSearch ? "Clear search" : undefined}
                onAction={reportSearch ? () => setReportSearch("") : undefined}
              />
            ) : (
              <div className="cash-report-table-wrap">
                <table className="cash-report-table">
                  <thead>
                    <tr>
                      <th>Team Member</th>
                      <th>Events</th>
                      <th>Allocated</th>
                      <th>Paid</th>
                      <th>Payment progress</th>
                      <th>Pending</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredMemberReports.map(report => {
                      const progress =
                        report.allocated > 0
                          ? Math.min(100, (report.paid / report.allocated) * 100)
                          : 0;
                      const status =
                        report.pending <= 0
                          ? "paid"
                          : report.paid > 0
                            ? "partial"
                            : "unpaid";
                      return (
                        <tr key={report.id}>
                          <td>
                            <div className="cash-report-person">
                              <div className="cash-report-avatar">
                                {(report.name || "?").trim().slice(0, 1).toUpperCase()}
                              </div>
                              <div>
                                <strong>{report.name}</strong>
                                <small>Team member</small>
                              </div>
                            </div>
                          </td>
                          <td>{report.eventCount}</td>
                          <td>{money(report.allocated)}</td>
                          <td className="cash-positive">{money(report.paid)}</td>
                          <td>
                            <div style={{ minWidth: 95 }}>
                              <small style={{ color: "var(--text-subtle)" }}>
                                {progress.toFixed(0)}%
                              </small>
                              <div className="cash-report-progress">
                                <span style={{ width: `${progress}%` }} />
                              </div>
                            </div>
                          </td>
                          <td className="cash-negative">{money(report.pending)}</td>
                          <td>
                            <span className={`cash-report-status ${status}`}>
                              {status === "paid"
                                ? "Paid"
                                : status === "partial"
                                  ? "Partial"
                                  : "Unpaid"}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="cash-report-toolbar">
              <div className="cash-report-toolbar-title">
                <h3>Period performance</h3>
                <p>Review allocations and payments for a selected period.</p>
              </div>
            </div>

            <div className="cash-report-period-controls">
              <select
                aria-label="Report period"
                className="cash-input"
                value={periodMode}
                onChange={e => setPeriodMode(e.target.value as PeriodMode)}
              >
                <option value="daily">Day</option>
                <option value="monthly">Month</option>
                <option value="yearly">Year</option>
                <option value="custom">Custom range</option>
              </select>

              {periodMode === "daily" && (
                <input
                  className="cash-input"
                  type="date"
                  aria-label="Day"
                  value={selectedDay}
                  onChange={e => setSelectedDay(e.target.value)}
                />
              )}

              {periodMode === "monthly" && (
                <input
                  className="cash-input"
                  type="month"
                  aria-label="Month"
                  value={selectedMonth}
                  onChange={e => setSelectedMonth(e.target.value)}
                />
              )}

              {periodMode === "yearly" && (
                <select
                  className="cash-input"
                  aria-label="Year"
                  value={selectedYear}
                  onChange={e => setSelectedYear(e.target.value)}
                >
                  {yearOptions.map(year => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>
              )}

              {periodMode === "custom" && (
                <>
                  <label className="cash-period-field">
                    <span>From</span>
                    <input
                      className="cash-input"
                      type="date"
                      value={customFrom}
                      max={customTo || undefined}
                      onChange={e => setCustomFrom(e.target.value)}
                    />
                  </label>
                  <label className="cash-period-field">
                    <span>To</span>
                    <input
                      className="cash-input"
                      type="date"
                      value={customTo}
                      min={customFrom || undefined}
                      onChange={e => setCustomTo(e.target.value)}
                    />
                  </label>
                </>
              )}
            </div>

            {periodRange.invalid ? (
              <p className="cash-period-warning">
                Choose a valid {periodMode === "custom" ? "date range" : "period"} to see
                results.
              </p>
            ) : (
              <p className="cash-period-label">
                Showing events attended in <strong>{periodRange.label}</strong>
              </p>
            )}

            <div className="cash-report-kpis">
              <div className="cash-report-kpi blue">
                <div className="cash-report-kpi-label">▤ ALLOCATED</div>
                <strong>{money(periodSummary.allocated)}</strong>
                <small>
                  {periodSummary.eventCount} event
                  {periodSummary.eventCount === 1 ? "" : "s"} in period
                </small>
              </div>
              <div className="cash-report-kpi green">
                <div className="cash-report-kpi-label">↗ PAID</div>
                <strong>{money(periodSummary.paid)}</strong>
                <small>
                  {periodPaymentCount} payment
                  {periodPaymentCount === 1 ? "" : "s"} received
                </small>
              </div>
              <div className="cash-report-kpi amber">
                <div className="cash-report-kpi-label">◷ PENDING</div>
                <strong>{money(periodSummary.pending)}</strong>
                <small>Outstanding balance</small>
              </div>
              <div className="cash-report-kpi violet">
                <div className="cash-report-kpi-label">◎ COLLECTION RATE</div>
                <strong>
                  {periodSummary.allocated > 0
                    ? `${Math.min(100, (periodSummary.paid / periodSummary.allocated) * 100).toFixed(1)}%`
                    : "0.0%"}
                </strong>
                <small>Paid compared with allocated</small>
              </div>
            </div>

            <div className="cash-report-period-footer">
              <span>Collection progress</span>
              <strong>
                {periodSummary.allocated > 0
                  ? `${Math.min(100, (periodSummary.paid / periodSummary.allocated) * 100).toFixed(1)}% collected`
                  : "No allocation recorded"}
              </strong>
            </div>
            <div className="cash-report-progress" style={{ height: 10, marginTop: 10 }}>
              <span
                style={{
                  width: `${
                    periodSummary.allocated > 0
                      ? Math.min(
                          100,
                          (periodSummary.paid / periodSummary.allocated) * 100
                        )
                      : 0
                  }%`
                }}
              />
            </div>
          </>
        )}
      </div>
    </section>
  );
}
