import { useCallback } from "react";
import { CalendarDays } from "lucide-react";
import EmptyState from "../shared/EmptyState";
import CashEventCard from "./CashEventCard";
import CashEventFilters from "./CashEventFilters";
import EventCompare from "./EventCompare";
import type {
  CashDistribution,
  EventCategory,
  PendingPayment,
  TeamMember,
  Transaction
} from "../../types";
import type { CashEventActions } from "../../hooks/cash/useCashEventActions";
import type { CashEventFiltersState } from "../../hooks/cash/useCashEventFilters";

interface Props {
  /** Search, filters and the filtered list. */
  filters: CashEventFiltersState;
  /** What is open on a card, and the card buttons. */
  actions: CashEventActions;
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
  const { clearAllFilters, filteredEvents, sortedEvents } = filters;
  const { expandedEventId, moreMenuEventId } = actions.open;
  const { set } = actions;
  const {
    openPayment,
    payAll: payAllPendingMembers,
    openReceive,
    deletePayment,
    duplicate: duplicateEvent,
    remove: deleteEvent
  } = actions.card;
  const filteredEventCount = filteredEvents.length;
  const onClearFilters = clearAllFilters;
  // One stable function per action, shared by every card.
  const toggleDetails = useCallback(
    (id: string) => set("expandedEventId", current => (current === id ? null : id)),
    [set]
  );
  const showDetails = useCallback((id: string) => set("expandedEventId", id), [set]);
  const toggleMenu = useCallback(
    (id: string) => set("moreMenuEventId", current => (current === id ? null : id)),
    [set]
  );
  const closeMenu = useCallback(() => set("moreMenuEventId", null), [set]);

  return (
    <section
      className="cash-section"
      id="cash-history"
      aria-labelledby="cash-history-title"
    >
      <CashEventFilters
        eventCount={filteredEventCount}
        filters={filters}
        teamMembers={teamMembers}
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
              onReceive={openReceive}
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
