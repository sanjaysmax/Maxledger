import { useMemo, useState } from "react";
import {
  eventPaid,
  eventPending,
  compareByExpectedDate,
  eventStatus,
  type PaymentFilter
} from "../services/distributionMath";
import { matchesCategoryFilter, NO_CATEGORY } from "../services/eventCategories";
import { formatDate } from "../services/format";
import type { CashDistribution, TeamMember } from "../types";

/** Search, filters and sort order of the event list. */
export function useCashEventFilters({
  distributions,
  teamMembers
}: {
  distributions: CashDistribution[];
  teamMembers: TeamMember[];
}) {
  const [eventSearch, setEventSearch] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [filterDate, setFilterDate] = useState("");
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>("all");
  const [teamFilter, setTeamFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");

  const [eventSort, setEventSort] = useState("expectedDate");

  const activeFilters: { key: string; label: string; clear: () => void }[] = [];

  if (eventSearch.trim()) {
    activeFilters.push({
      key: "search",
      label: `Search: ${eventSearch.trim()}`,
      clear: () => setEventSearch("")
    });
  }
  if (filterDate) {
    activeFilters.push({
      key: "date",
      label: `Date: ${formatDate(filterDate)}`,
      clear: () => setFilterDate("")
    });
  }
  if (teamFilter !== "all") {
    activeFilters.push({
      key: "team",
      label: `Member: ${teamMembers.find(m => m.id === teamFilter)?.name || "Unknown"}`,
      clear: () => setTeamFilter("all")
    });
  }
  if (categoryFilter !== "all") {
    activeFilters.push({
      key: "category",
      label: `Category: ${categoryFilter === NO_CATEGORY ? "No category" : categoryFilter}`,
      clear: () => setCategoryFilter("all")
    });
  }

  function clearAllFilters() {
    setEventSearch("");
    setFilterDate("");
    setPaymentFilter("all");
    setTeamFilter("all");
    setCategoryFilter("all");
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
    eventSearch,
    setEventSearch,
    showFilters,
    setShowFilters,
    filterDate,
    setFilterDate,
    paymentFilter,
    setPaymentFilter,
    teamFilter,
    setTeamFilter,
    categoryFilter,
    setCategoryFilter,
    eventSort,
    setEventSort,
    activeFilters,
    filteredEvents,
    sortedEvents,
    clearAllFilters
  };
}
