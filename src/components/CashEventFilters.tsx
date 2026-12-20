import type { Dispatch, SetStateAction } from "react";
import FilterChips, { type FilterChip } from "./FilterChips";
import { NO_CATEGORY } from "../services/eventCategories";
import type { PaymentFilter } from "../services/distributionMath";
import type { TeamMember } from "../types";

const PAYMENT_CHIPS: FilterChip<PaymentFilter>[] = [
  { id: "all", label: "All" },
  { id: "unpaid", label: "Pending" },
  { id: "partial", label: "Partial" },
  { id: "paid", label: "Paid" }
];

interface Props {
  /** How many events pass the filters now. */
  eventCount: number;
  eventSearch: string;
  setEventSearch: (value: string) => void;
  showFilters: boolean;
  setShowFilters: Dispatch<SetStateAction<boolean>>;
  /** One chip per filter that is on, each with its own way to clear it. */
  activeFilters: { key: string; label: string; clear: () => void }[];
  clearAllFilters: () => void;
  filterDate: string;
  setFilterDate: (value: string) => void;
  paymentFilter: PaymentFilter;
  setPaymentFilter: (value: PaymentFilter) => void;
  eventSort: string;
  setEventSort: (value: string) => void;
  teamFilter: string;
  setTeamFilter: (value: string) => void;
  teamMembers: TeamMember[];
  categoryFilter: string;
  setCategoryFilter: (value: string) => void;
  categoryChoices: string[];
  categoryLabel: (name: string) => string;
}

/**
 * The top of Event History: the heading, the search box, the Filters panel and
 * the chips for the filters that are on. It keeps no state of its own.
 */
export default function CashEventFilters({
  eventCount,
  eventSearch,
  setEventSearch,
  showFilters,
  setShowFilters,
  activeFilters,
  clearAllFilters,
  filterDate,
  setFilterDate,
  paymentFilter,
  setPaymentFilter,
  eventSort,
  setEventSort,
  teamFilter,
  setTeamFilter,
  teamMembers,
  categoryFilter,
  setCategoryFilter,
  categoryChoices,
  categoryLabel
}: Props) {
  return (
    <>
      <div className="cash-section-head">
        <div>
          <h2 id="cash-history-title">Event History</h2>
          <p>View, manage, and track every event payment.</p>
        </div>
        <span className="cash-badge">{eventCount} events</span>
      </div>

      <div className="cash-searchbar">
        <input
          aria-label="Search events by name, client, location, category or member"
          className="cash-input"
          placeholder="Search event, client, location, category..."
          value={eventSearch}
          onChange={e => setEventSearch(e.target.value)}
        />

        <button
          type="button"
          className="cash-filter-toggle"
          aria-expanded={showFilters}
          aria-controls="cash-filter-panel"
          onClick={() => setShowFilters(open => !open)}
        >
          Filters
          {activeFilters.length > 0 && (
            <span className="cash-filter-count">{activeFilters.length}</span>
          )}
        </button>
      </div>

      {showFilters && (
        <div id="cash-filter-panel" className="cash-filter-grid">
          <input
            aria-label="Filter by event date"
            className="cash-input"
            type="date"
            value={filterDate}
            onChange={e => setFilterDate(e.target.value)}
          />

          <div className="cash-filter-status">
            <FilterChips
              chips={PAYMENT_CHIPS}
              value={paymentFilter}
              onChange={setPaymentFilter}
              label="Filter by payment status"
            />
          </div>
          <select
            aria-label="Sort events"
            className="cash-input"
            value={eventSort}
            onChange={e => setEventSort(e.target.value)}
          >
            <option value="expectedDate">Expected payment date (nearest first)</option>
            <option value="pendingFirst">Pending first</option>
            <option value="newest">Newest events</option>
            <option value="oldest">Oldest events</option>
            <option value="pending">Highest pending amount</option>
            <option value="paid">Highest paid amount</option>
          </select>

          <select
            aria-label="Filter by team member"
            className="cash-input"
            value={teamFilter}
            onChange={e => setTeamFilter(e.target.value)}
          >
            <option value="all">All team members</option>
            {teamMembers.map(member => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by category"
            className="cash-input"
            value={categoryFilter}
            onChange={e => setCategoryFilter(e.target.value)}
          >
            <option value="all">All categories</option>
            {categoryChoices.map(name => (
              <option key={name} value={name}>
                {categoryLabel(name)}
              </option>
            ))}
            <option value={NO_CATEGORY}>No category</option>
          </select>
        </div>
      )}

      {activeFilters.length > 0 && (
        <div className="cash-chips" role="group" aria-label="Active filters">
          {activeFilters.map(chip => (
            <button
              type="button"
              key={chip.key}
              className="cash-chip"
              onClick={chip.clear}
              aria-label={`Remove filter ${chip.label}`}
            >
              {chip.label} <span aria-hidden="true">×</span>
            </button>
          ))}
          <button
            type="button"
            className="cash-chip cash-chip-clear"
            onClick={clearAllFilters}
          >
            Clear all
          </button>
        </div>
      )}
    </>
  );
}
