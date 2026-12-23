import { useCallback } from "react";
import { CalendarDays } from "lucide-react";
import EmptyState from "./EmptyState";
import CashEventCard from "./CashEventCard";
import CashEventFilters from "./CashEventFilters";
import EventCompare from "./EventCompare";
import type {
  CashDistribution,
  EventCategory,
  PendingPayment,
  TeamMember,
  Transaction
} from "../types";
import type { useCashEventActions } from "../hooks/useCashEventActions";
import type { useCashEventFilters } from "../hooks/useCashEventFilters";

interface Props {
  /** Search, filters and the filtered list. */
  filters: ReturnType<typeof useCashEventFilters>;
  /** What is open on a card, and the card buttons. */
  actions: ReturnType<typeof useCashEventActions>;
  teamMembers: TeamMember[];
  categoryChoices: string[];
  categoryLabel: (name: string) => string;
  distributions: CashDistribution[];
  eventCategories: EventCategory[];
  pendingPayments: PendingPayment[];
  onPendingPaymentsChange: (items: PendingPayment[]) => void;
  transactions: Transaction[];
  expenseCategories: string[];
  onAddEventExpense: (expense: Transaction) => void;
  startNew: () => void;
  openEditEvent: (event: CashDistribution) => void;
}

/**
 * Event History: the heading and filters, the empty states and the list of
 * event cards. It keeps no state of its own: the screen owns what is open.
 */
export default function CashEventHistory(props: Props) {
  const { filters, actions, teamMembers, categoryChoices, categoryLabel } = props;
  const { distributions, eventCategories, pendingPayments, transactions } = props;
  const { onPendingPaymentsChange, expenseCategories, onAddEventExpense } = props;
  const { startNew, openEditEvent } = props;
  const {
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
    categoryFilter,
    setCategoryFilter,
    filteredEvents,
    sortedEvents
  } = filters;
  const {
    expandedEventId,
    setExpandedEventId,
    moreMenuEventId,
    setMoreMenuEventId,
    stableOpenPayment: openPayment,
    stablePayAll: payAllPendingMembers,
    stableDeletePayment: deletePayment,
    stableDuplicate: duplicateEvent,
    stableDelete: deleteEvent
  } = actions;
  const filteredEventCount = filteredEvents.length;
  const onClearFilters = clearAllFilters;
  // One stable function per action, shared by every card.
  const toggleDetails = useCallback(
    (id: string) => setExpandedEventId(current => (current === id ? null : id)),
    [setExpandedEventId]
  );
  const showDetails = useCallback(
    (id: string) => setExpandedEventId(id),
    [setExpandedEventId]
  );
  const toggleMenu = useCallback(
    (id: string) => setMoreMenuEventId(current => (current === id ? null : id)),
    [setMoreMenuEventId]
  );
  const closeMenu = useCallback(() => setMoreMenuEventId(null), [setMoreMenuEventId]);

  return (
    <section
      className="cash-section"
      id="cash-history"
      aria-labelledby="cash-history-title"
    >
      <CashEventFilters
        eventCount={filteredEventCount}
        eventSearch={eventSearch}
        setEventSearch={setEventSearch}
        showFilters={showFilters}
        setShowFilters={setShowFilters}
        activeFilters={activeFilters}
        clearAllFilters={clearAllFilters}
        filterDate={filterDate}
        setFilterDate={setFilterDate}
        paymentFilter={paymentFilter}
        setPaymentFilter={setPaymentFilter}
        eventSort={eventSort}
        setEventSort={setEventSort}
        teamFilter={teamFilter}
        setTeamFilter={setTeamFilter}
        teamMembers={teamMembers}
        categoryFilter={categoryFilter}
        setCategoryFilter={setCategoryFilter}
        categoryChoices={categoryChoices}
        categoryLabel={categoryLabel}
      />

      {filteredEventCount === 0 ? (
        distributions.length === 0 ? (
          <EmptyState
            icon={<CalendarDays />}
            title="No events yet"
            hint="Create an event to split and track team payments."
            actionLabel="Create event"
            onAction={startNew}
          />
        ) : (
          <EmptyState
            icon={<CalendarDays />}
            title="No events match"
            hint="Try changing your filters."
            actionLabel="Clear filters"
            onAction={onClearFilters}
          />
        )
      ) : (
        <div className="cash-event-list">
          <EventCompare
            events={distributions}
            payments={pendingPayments}
            transactions={transactions}
          />

          {sortedEvents.map(event => (
            <CashEventCard
              key={event.id}
              event={event}
              eventCategories={eventCategories}
              expanded={expandedEventId === event.id}
              menuOpen={moreMenuEventId === event.id}
              pendingPayments={pendingPayments}
              onPendingPaymentsChange={onPendingPaymentsChange}
              transactions={transactions}
              expenseCategories={expenseCategories}
              onAddEventExpense={onAddEventExpense}
              onToggleDetails={toggleDetails}
              onShowDetails={showDetails}
              onPay={openPayment}
              onPayAll={payAllPendingMembers}
              onDeletePayment={deletePayment}
              onToggleMenu={toggleMenu}
              onCloseMenu={closeMenu}
              onEdit={openEditEvent}
              onDuplicate={duplicateEvent}
              onDelete={deleteEvent}
            />
          ))}
        </div>
      )}
    </section>
  );
}
