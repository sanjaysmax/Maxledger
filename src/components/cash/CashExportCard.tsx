import { NO_CATEGORY } from "../../services/cash/eventCategories";
import { NO_CLIENT, type ExportScopeMode } from "../../services/cash/cashExportScope";
import type { PeriodMode } from "../../services/dates/periodRange";
import type { EventClient } from "../../types";
import type { CashExporter } from "../../hooks/cash/useCashExport";

interface Props {
  /** The export choices and the button that runs them. */
  exporter: CashExporter;
  categoryChoices: string[];
  categoryLabel: (name: string) => string;
  eventClients: EventClient[];
  yearOptions: string[];
}

/**
 * The Export card at the bottom of Cash Distribution: what to export, the
 * scope, the period and the Excel / PDF / CSV buttons. It keeps no state of
 * its own.
 */
export default function CashExportCard(props: Props) {
  const { exporter, categoryChoices, categoryLabel, eventClients, yearOptions } = props;
  const { set, memberOptions: exportMemberOptions, runExport } = exporter;
  const { content: exportContent, teamAmounts: exportTeamAmounts } = exporter.choices;
  const { mode: exportMode, categories: exportCategories } = exporter.choices;
  const { clients: exportClients, memberId: exportMemberId } = exporter.choices;
  const { periodChoice: exportPeriodChoice, day: exportDay } = exporter.choices;
  const { month: exportMonth, year: exportYear } = exporter.choices;
  const { from: exportFrom, to: exportTo } = exporter.choices;
  const { periodInvalid: exportPeriodInvalid, needsChoice: exportNeedsChoice } = exporter;
  const { teamCount: exportTeamCount, selection: exportSelection } = exporter;
  const exportEventCount = exportSelection.events.length;
  const exportLabel = exportSelection.label;
  return (
    <section
      className="cash-section"
      id="cash-export"
      aria-labelledby="cash-export-title"
    >
      <h3 id="cash-export-title">Export</h3>
      <div className="cash-muted" style={{ marginBottom: 12 }}>
        Download events or the team list as Excel, PDF or CSV. Choose a period, and
        optionally narrow it to one category or one team member.
      </div>

      <div className="cash-form-grid" style={{ marginBottom: 12 }}>
        <div className="cash-field">
          <label htmlFor="cash-export-content">What to export</label>
          <select
            id="cash-export-content"
            className="cash-input"
            value={exportContent}
            onChange={e => set("content", e.target.value as "events" | "team")}
          >
            <option value="events">Event details</option>
            <option value="team">Team list</option>
          </select>
        </div>

        {exportContent === "team" && (
          <div className="cash-field">
            <label className="cash-check" htmlFor="cash-export-team-amounts">
              <input
                id="cash-export-team-amounts"
                type="checkbox"
                checked={exportTeamAmounts}
                onChange={e => set("teamAmounts", e.target.checked)}
              />{" "}
              Include allocated, paid and pending amounts
            </label>
          </div>
        )}

        <div className="cash-field">
          <label htmlFor="cash-export-scope">Export</label>
          <select
            id="cash-export-scope"
            className="cash-input"
            value={exportMode}
            onChange={e => set("mode", e.target.value as ExportScopeMode)}
          >
            <option value="all">All events</option>
            <option value="category">By category</option>
            <option value="member">By team member</option>
            <option value="client">By client</option>
          </select>
        </div>

        {exportMode === "category" && (
          <div className="cash-field cash-export-categories">
            <span id="cash-export-category-label">Categories (pick one or more)</span>
            <div
              className="chip-row chip-row-wrap"
              role="group"
              aria-labelledby="cash-export-category-label"
            >
              {[...categoryChoices, NO_CATEGORY].map(name => {
                const selected = exportCategories.includes(name);
                return (
                  <button
                    key={name}
                    type="button"
                    className={`filter-chip${selected ? " filter-chip-active" : ""}`}
                    aria-pressed={selected}
                    onClick={() =>
                      set("categories", current =>
                        current.includes(name)
                          ? current.filter(item => item !== name)
                          : [...current, name]
                      )
                    }
                  >
                    {name === NO_CATEGORY ? "No category" : categoryLabel(name)}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {exportMode === "client" && (
          <div className="cash-field cash-export-categories">
            <span id="cash-export-client-label">Clients (pick one or more)</span>
            <div
              className="chip-row chip-row-wrap"
              role="group"
              aria-labelledby="cash-export-client-label"
            >
              {[
                ...eventClients.map(item => item.name).sort((a, b) => a.localeCompare(b)),
                NO_CLIENT
              ].map(name => {
                const selected = exportClients.includes(name);
                return (
                  <button
                    key={name}
                    type="button"
                    className={`filter-chip${selected ? " filter-chip-active" : ""}`}
                    aria-pressed={selected}
                    onClick={() =>
                      set("clients", current =>
                        current.includes(name)
                          ? current.filter(item => item !== name)
                          : [...current, name]
                      )
                    }
                  >
                    {name === NO_CLIENT ? "No client" : name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {exportMode === "member" && (
          <div className="cash-field">
            <label htmlFor="cash-export-member">Team member</label>
            <select
              id="cash-export-member"
              className="cash-input"
              value={exportMemberId}
              onChange={e => set("memberId", e.target.value)}
            >
              <option value="">Select team member</option>
              {exportMemberOptions.map(person => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </select>
          </div>
        )}
        {
          <>
            <div className="cash-field">
              <label htmlFor="cash-export-period">Period</label>
              <select
                id="cash-export-period"
                className="cash-input"
                value={exportPeriodChoice}
                onChange={e => set("periodChoice", e.target.value as "all" | PeriodMode)}
              >
                <option value="all">All time</option>
                <option value="daily">Day</option>
                <option value="monthly">Month</option>
                <option value="yearly">Year</option>
                <option value="custom">Custom range</option>
              </select>
            </div>

            {exportPeriodChoice === "daily" && (
              <div className="cash-field">
                <label htmlFor="cash-export-day">Day</label>
                <input
                  id="cash-export-day"
                  className="cash-input"
                  type="date"
                  value={exportDay}
                  onChange={e => set("day", e.target.value)}
                />
              </div>
            )}

            {exportPeriodChoice === "monthly" && (
              <div className="cash-field">
                <label htmlFor="cash-export-month">Month</label>
                <input
                  id="cash-export-month"
                  className="cash-input"
                  type="month"
                  value={exportMonth}
                  onChange={e => set("month", e.target.value)}
                />
              </div>
            )}

            {exportPeriodChoice === "yearly" && (
              <div className="cash-field">
                <label htmlFor="cash-export-year">Year</label>
                <select
                  id="cash-export-year"
                  className="cash-input"
                  value={exportYear}
                  onChange={e => set("year", e.target.value)}
                >
                  {yearOptions.map(year => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {exportPeriodChoice === "custom" && (
              <>
                <div className="cash-field">
                  <label htmlFor="cash-export-from">From</label>
                  <input
                    id="cash-export-from"
                    className="cash-input"
                    type="date"
                    value={exportFrom}
                    max={exportTo || undefined}
                    onChange={e => set("from", e.target.value)}
                  />
                </div>
                <div className="cash-field">
                  <label htmlFor="cash-export-to">To</label>
                  <input
                    id="cash-export-to"
                    className="cash-input"
                    type="date"
                    value={exportTo}
                    min={exportFrom || undefined}
                    onChange={e => set("to", e.target.value)}
                  />
                </div>
              </>
            )}
          </>
        }
      </div>

      {exportPeriodInvalid && (
        <p className="cash-period-warning">
          Choose a valid {exportPeriodChoice === "custom" ? "date range" : "period"} to
          export.
        </p>
      )}

      {!exportNeedsChoice && (
        <div className="cash-muted" style={{ marginBottom: 12 }}>
          {exportContent === "team"
            ? `${exportTeamCount} team ${exportTeamCount === 1 ? "member" : "members"} from ${exportEventCount} ${exportEventCount === 1 ? "event" : "events"} will be exported (${exportLabel}).`
            : `${exportEventCount} ${exportEventCount === 1 ? "event" : "events"} will be exported (${exportLabel}).`}
        </div>
      )}

      <div className="cash-actions">
        <button className="cash-button" onClick={() => runExport("excel")}>
          Export Excel
        </button>
        <button className="cash-button" onClick={() => runExport("pdf")}>
          Export PDF
        </button>
        <button className="cash-button" onClick={() => runExport("csv")}>
          Export CSV
        </button>
      </div>
    </section>
  );
}
