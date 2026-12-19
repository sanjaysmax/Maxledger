import { Search, SlidersHorizontal, X } from "lucide-react";
import FilterChips from "./FilterChips";
import { labelWithEmoji } from "../services/emoji";
import { formatDate } from "../services/format";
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
  // What is narrowing the list, each with its own way to switch it off. Shown
  // under the search box while the filter panel is closed, so the person can
  // always see why some entries are missing.
  const activeChips: { key: string; label: string; remove: () => void }[] = [];

  if (typeFilter !== "all") {
    activeChips.push({
      key: "type",
      label: typeFilter === "income" ? "Income" : "Expenses",
      remove: () => onTypeFilterChange("all")
    });
  }

  if (categoryFilter !== "all") {
    activeChips.push({
      key: "category",
      label: labelWithEmoji(categoryFilter, categories),
      remove: () => onCategoryChange("all")
    });
  }

  if (dateFrom || dateTo) {
    activeChips.push({
      key: "date",
      label:
        dateFrom && dateTo
          ? `${formatDate(dateFrom)} – ${formatDate(dateTo)}`
          : dateFrom
            ? `From ${formatDate(dateFrom)}`
            : `Until ${formatDate(dateTo)}`,
      remove: () => {
        onDateFromChange("");
        onDateToChange("");
      }
    });
  }

  if (amountMin !== "" || amountMax !== "") {
    activeChips.push({
      key: "amount",
      label:
        amountMin !== "" && amountMax !== ""
          ? `₹${amountMin} – ₹${amountMax}`
          : amountMin !== ""
            ? `Min ₹${amountMin}`
            : `Max ₹${amountMax}`,
      remove: () => {
        onAmountMinChange("");
        onAmountMaxChange("");
      }
    });
  }

  if (sortOrder !== "newest") {
    activeChips.push({
      key: "sort",
      label: "Oldest first",
      remove: () => onSortChange("newest")
    });
  }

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

      {!showFilters && activeChips.length > 0 && (
        <div
          className="home-active-filters mx-fade-in"
          role="group"
          aria-label="Active filters"
        >
          {activeChips.map(chip => (
            <button
              key={chip.key}
              type="button"
              className="home-active-chip mx-card-press"
              aria-label={`Remove filter: ${chip.label}`}
              onClick={chip.remove}
            >
              {chip.label}
              <X size={14} strokeWidth={1.5} aria-hidden="true" />
            </button>
          ))}

          {activeChips.length > 1 && (
            <button
              type="button"
              className="home-active-chip home-active-clear mx-card-press"
              onClick={onClearFilters}
            >
              Clear all
            </button>
          )}
        </div>
      )}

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
