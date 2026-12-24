import { useDeferredValue, useMemo, useState } from "react";
import type { Filter } from "../../appConfig";
import {
  presetForRange,
  rangeForPreset,
  type RangePreset
} from "../../services/dates/dateRanges";
import {
  countActiveFilters,
  hasActiveFilters as anyFilterActive,
  totalsByType
} from "../../services/home/transactionFilterSummary";
import {
  filterAndSortTransactions,
  groupTransactionsByDay
} from "../../services/home/transactionList";
import type { Transaction } from "../../types";

// The Home list's search and filter controls, and the list they produce.
// snapshotList arms the list's slide animation before a filter changes it.
export function useTransactionFilters(
  transactions: Transaction[],
  snapshotList: (removedId?: string) => void
) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [amountMin, setAmountMin] = useState("");
  const [amountMax, setAmountMax] = useState("");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");

  // The box updates at once; the filtering of a long list follows a moment
  // later, so typing stays smooth on a slower phone.
  const deferredSearch = useDeferredValue(search);

  const visibleTransactions = useMemo(
    () =>
      filterAndSortTransactions(transactions, {
        search: deferredSearch,
        type: filter,
        category: categoryFilter,
        dateFrom,
        dateTo,
        amountMin,
        amountMax,
        sortOrder
      }),
    [
      transactions,
      deferredSearch,
      filter,
      categoryFilter,
      dateFrom,
      dateTo,
      amountMin,
      amountMax,
      sortOrder
    ]
  );

  const activePreset = presetForRange(dateFrom, dateTo);

  const controls = {
    search,
    type: filter,
    category: categoryFilter,
    dateFrom,
    dateTo,
    amountMin,
    amountMax,
    sortOrder
  };

  const activeFilterCount = countActiveFilters(controls);

  const groupedTransactions = useMemo(
    () => groupTransactionsByDay(visibleTransactions),
    [visibleTransactions]
  );

  const hasActiveFilters = anyFilterActive(controls);

  const { income: visibleIncome, expenses: visibleExpenses } =
    totalsByType(visibleTransactions);

  function clearTransactionFilters() {
    snapshotList();
    setSearch("");
    setFilter("all");
    setCategoryFilter("all");
    setDateFrom("");
    setDateTo("");
    setAmountMin("");
    setAmountMax("");
    setSortOrder("newest");
  }

  function applyDatePreset(preset: RangePreset) {
    const range = rangeForPreset(preset);
    snapshotList();
    setDateFrom(range.from);
    setDateTo(range.to);
  }

  return {
    search,
    setSearch,
    filter,
    setFilter,
    categoryFilter,
    setCategoryFilter,
    dateFrom,
    setDateFrom,
    dateTo,
    setDateTo,
    amountMin,
    setAmountMin,
    amountMax,
    setAmountMax,
    sortOrder,
    setSortOrder,
    visibleTransactions,
    groupedTransactions,
    activePreset,
    activeFilterCount,
    hasActiveFilters,
    visibleIncome,
    visibleExpenses,
    clearTransactionFilters,
    applyDatePreset
  };
}
