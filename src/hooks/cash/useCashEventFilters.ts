import { useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { useFields, type SetField } from "./useFields";
import {
  eventPaid,
  eventPending,
  compareByExpectedDate,
  eventStatus,
  type PaymentFilter
} from "../../services/cash/distributionMath";
import { matchesCategoryFilter, NO_CATEGORY } from "../../services/cash/eventCategories";
import { formatDate } from "../../services/money/format";
import type { CashDistribution, TeamMember } from "../../types";

interface FilterValues {
  search: string;
  date: string;
  payment: PaymentFilter;
  team: string;
  category: string;
  sort: string;
}

/** What the event list and its filter bar may use. */
export interface CashEventFiltersState {
  values: FilterValues;
  set: SetField<FilterValues>;
  showFilters: boolean;
  setShowFilters: Dispatch<SetStateAction<boolean>>;
  activeFilters: { key: string; label: string; clear: () => void }[];
  filteredEvents: CashDistribution[];
  sortedEvents: CashDistribution[];
  clearAllFilters: () => void;
}

/** Search, filters and sort order of the event list. */
export function useCashEventFilters({
  distributions,
  teamMembers
}: {
  distributions: CashDistribution[];
  teamMembers: TeamMember[];
}): CashEventFiltersState {
  const [values, set] = useFields(() => ({
    search: "",
    date: "",
    payment: "all" as PaymentFilter,
    team: "all",
    category: "all",
    sort: "expectedDate"
  }));
  const [showFilters, setShowFilters] = useState(false);
  const {
    search: eventSearch,
    date: filterDate,
    payment: paymentFilter,
    team: teamFilter,
    category: categoryFilter,
    sort: eventSort
  } = values;

  const activeFilters: { key: string; label: string; clear: () => void }[] = [];

  if (eventSearch.trim()) {
    activeFilters.push({
      key: "search",
      label: `Search: ${eventSearch.trim()}`,
      clear: () => set("search", "")
    });
  }
  if (filterDate) {
    activeFilters.push({
      key: "date",
      label: `Date: ${formatDate(filterDate)}`,
      clear: () => set("date", "")
    });
  }
  if (teamFilter !== "all") {
    activeFilters.push({
      key: "team",
      label: `Member: ${teamMembers.find(m => m.id === teamFilter)?.name || "Unknown"}`,
      clear: () => set("team", "all")
    });
  }
  if (categoryFilter !== "all") {
    activeFilters.push({
      key: "category",
      label: `Category: ${categoryFilter === NO_CATEGORY ? "No category" : categoryFilter}`,
      clear: () => set("category", "all")
    });
  }

  function clearAllFilters() {
    set("search", "");
    set("date", "");
    set("payment", "all");
    set("team", "all");
    set("category", "all");
  }

  const filteredEvents = useMemo(
    () =>
      distributions.filter(event => {
        const query = eventSearch.trim().toLowerCase();

        const matchesName =
          !query ||
          event.eventName.toLowerCase().includes(query) ||
          (event.clientName || "").toLowerCase().includes(query) ||
          (event.location || "").toLowerCase().includes(query) ||
          (event.category || "").toLowerCase().includes(query);

        const matchesDate = !filterDate || event.eventAttendedDate === filterDate;

        const matchesStatus =
          paymentFilter === "all" || eventStatus(event) === paymentFilter;

        const matchesTeam =
          teamFilter === "all" ||
          event.members.some(member => member.teamMemberId === teamFilter);

        const matchesCategory = matchesCategoryFilter(event, categoryFilter);

        return (
          matchesName && matchesDate && matchesStatus && matchesTeam && matchesCategory
        );
      }),
    [distributions, eventSearch, filterDate, paymentFilter, teamFilter, categoryFilter]
  );

  const sortedEvents = useMemo(() => {
    const items = [...filteredEvents];

    switch (eventSort) {
      case "expectedDate":
        return items.sort(compareByExpectedDate);

      case "pendingFirst":
        return items.sort((a, b) => {
          const aOpen = eventPending(a) > 0 ? 1 : 0;
          const bOpen = eventPending(b) > 0 ? 1 : 0;
          if (aOpen !== bOpen) return bOpen - aOpen;
          return (b.eventAttendedDate || "").localeCompare(a.eventAttendedDate || "");
        });

      case "oldest":
        return items.sort((a, b) =>
          (a.eventAttendedDate || "").localeCompare(b.eventAttendedDate || "")
        );

      case "pending":
        return items.sort((a, b) => eventPending(b) - eventPending(a));

      case "paid":
        return items.sort((a, b) => eventPaid(b) - eventPaid(a));

      default:
        return items.sort((a, b) =>
          (b.eventAttendedDate || "").localeCompare(a.eventAttendedDate || "")
        );
    }
  }, [filteredEvents, eventSort]);

  return {
    values,
    set,
    showFilters,
    setShowFilters,
    activeFilters,
    filteredEvents,
    sortedEvents,
    clearAllFilters
  };
}
