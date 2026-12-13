import { Search, SlidersHorizontal, X } from "lucide-react";
import FilterChips from "./FilterChips";
import { labelWithEmoji } from "../services/emoji";
import {
  RANGE_PRESETS,
  type RangePreset,
  type presetForRange
} from "../services/dateRanges";
import type { Category, Transaction } from "../types";

export type TypeFilter = "all" | "income" | "expense";

type Props = {
  search: string;
  onSearchChange: (value: string) => void;
  showFilters: boolean;
  onToggleFilters: () => void;
  /** How many filters are on; shown as a badge on the filter button. */
  activeFilterCount: number;
  hasActiveFilters: boolean;
  activePreset: ReturnType<typeof presetForRange>;
  onPresetChange: (preset: RangePreset) => void;
  /** Used only to list the categories that appear in the data. */
  transactions: readonly Transaction[];
  categories: Category[];
  categoryFilter: string;
  onCategoryChange: (value: string) => void;
  sortOrder: "newest" | "oldest";
  onSortChange: (value: "newest" | "oldest") => void;
  dateFrom: string;
  onDateFromChange: (value: string) => void;
  dateTo: string;
  onDateToChange: (value: string) => void;
  amountMin: string;
  onAmountMinChange: (value: string) => void;
  amountMax: string;
  onAmountMaxChange: (value: string) => void;
  typeFilter: TypeFilter;
  onTypeFilterChange: (value: TypeFilter) => void;
  onClearFilters: () => void;
};

/**
 * The search box, the filter button and panel, and the All / Income /
 * Expenses switch above the Home list. Moved out of App.tsx unchanged: it only
 * shows the current choices and reports changes. App owns the state.
 */
export default function TransactionFilters({
  search,
  onSearchChange,
  showFilters,
  onToggleFilters,
  activeFilterCount,
  hasActiveFilters,
  activePreset,
  onPresetChange,
  transactions,
  categories,
  categoryFilter,
  onCategoryChange,
  sortOrder,
  onSortChange,
  dateFrom,
  onDateFromChange,
  dateTo,
  onDateToChange,
  amountMin,
  onAmountMinChange,
  amountMax,
  onAmountMaxChange,
  typeFilter,
  onTypeFilterChange,
  onClearFilters
}: Props) {
  return (
    <>
      <div className="home-search-row">
        <div className="home-search">
          <Search size={18} strokeWidth={1.5} />
          <input
            aria-label="Search transactions"
            value={search}
            onChange={event => onSearchChange(event.target.value)}
            placeholder="Search name or category"
          />
          {search && (
            <button
              type="button"
              className="home-search-clear"
              aria-label="Clear search"
              onClick={() => onSearchChange("")}
            >
              <X size={18} strokeWidth={1.5} />
            </button>
          )}
        </div>

        <button
          type="button"
          className={`home-filter-toggle${
            showFilters || activeFilterCount > 0 ? " active" : ""
          }`}
          aria-expanded={showFilters}
          aria-label="Filters"
          onClick={onToggleFilters}
        >
          <SlidersHorizontal size={18} strokeWidth={1.5} />
          {activeFilterCount > 0 && (
            <span className="home-filter-badge">{activeFilterCount}</span>
          )}
        </button>
      </div>

      {showFilters && (
        <div className="home-filter-panel">
          <FilterChips
            label="Quick date range"
            chips={RANGE_PRESETS}
            value={activePreset}
            onChange={onPresetChange}
          />

          <div className="transaction-advanced-filters">
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={e => onCategoryChange(e.target.value)}
            >
              <option value="all">All categories</option>
              {[...new Set(transactions.map(item => item.category))]
                .sort()
                .map(category => (
                  <option key={category} value={category}>
                    {labelWithEmoji(category, categories)}
                  </option>
                ))}
            </select>

            <select
              aria-label="Sort transactions"
              value={sortOrder}
              onChange={e => onSortChange(e.target.value as "newest" | "oldest")}
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>

            <label className="filter-date-field">
              <span>From</span>
              <input
                type="date"
                aria-label="From date"
                value={dateFrom}
                onChange={e => onDateFromChange(e.target.value)}
              />
            </label>

            <label className="filter-date-field">
              <span>To</span>
              <input
                type="date"
                aria-label="To date"
                value={dateTo}
                onChange={e => onDateToChange(e.target.value)}
              />
            </label>

            <input
              type="number"
              inputMode="decimal"
              min="0"
              placeholder="Min ₹"
              aria-label="Minimum amount"
              value={amountMin}
              onChange={e => onAmountMinChange(e.target.value)}
            />

            <input
              type="number"
              inputMode="decimal"
              min="0"
              placeholder="Max ₹"
              aria-label="Maximum amount"
              value={amountMax}
              onChange={e => onAmountMaxChange(e.target.value)}
            />
          </div>

          {hasActiveFilters && (
            <button type="button" className="home-clear-filters" onClick={onClearFilters}>
              <X size={18} strokeWidth={1.5} /> Clear all filters
            </button>
          )}
        </div>
      )}

      <div className="home-segmented" role="group" aria-label="Transaction type">
        {(["all", "income", "expense"] as TypeFilter[]).map(option => (
          <button
            key={option}
            type="button"
            className={typeFilter === option ? "active" : ""}
            aria-pressed={typeFilter === option}
            onClick={() => onTypeFilterChange(option)}
          >
            {option === "all" ? "All" : option === "income" ? "Income" : "Expenses"}
          </button>
        ))}
      </div>
    </>
  );
}
