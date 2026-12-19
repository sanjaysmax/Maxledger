import { useMemo, useState } from "react";
import type { Filter } from "../appConfig";
import { presetForRange, rangeForPreset, type RangePreset } from "../services/dateRanges";
import { addMoney } from "../services/money";
import {
  filterAndSortTransactions,
  groupTransactionsByDay
} from "../services/transactionList";
import type { Transaction } from "../types";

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

  const visibleTransactions = useMemo(
    () =>
      filterAndSortTransactions(transactions, {
        search,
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
      search,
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

  const activeFilterCount =
    (categoryFilter !== "all" ? 1 : 0) +
    (dateFrom !== "" || dateTo !== "" ? 1 : 0) +
    (amountMin !== "" || amountMax !== "" ? 1 : 0) +
    (sortOrder !== "newest" ? 1 : 0);

  const groupedTransactions = useMemo(
    () => groupTransactionsByDay(visibleTransactions),
    [visibleTransactions]
  );

  const hasActiveFilters =
    search.trim() !== "" ||
    filter !== "all" ||
    categoryFilter !== "all" ||
    dateFrom !== "" ||
    dateTo !== "" ||
    amountMin !== "" ||
    amountMax !== "";

  const visibleIncome = visibleTransactions
    .filter(item => item.type === "income")
    .reduce((sum, item) => addMoney(sum, item.amount), 0);

  const visibleExpenses = visibleTransactions
    .filter(item => item.type === "expense")
    .reduce((sum, item) => addMoney(sum, item.amount), 0);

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
