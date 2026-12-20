import { useCallback, type Dispatch, type SetStateAction } from "react";
import { CalendarDays } from "lucide-react";
import EmptyState from "./EmptyState";
import CashEventCard from "./CashEventCard";
import CashEventFilters from "./CashEventFilters";
import EventCompare from "./EventCompare";
import type { PaymentFilter } from "../services/distributionMath";
import type {
  CashDistribution,
  DistributionMember,
  EventCategory,
  PendingPayment,
  TeamMember,
  Transaction
} from "../types";

interface Props {
  // Filters (passed straight to CashEventFilters)
  eventSearch: string;
  setEventSearch: (value: string) => void;
  showFilters: boolean;
  setShowFilters: Dispatch<SetStateAction<boolean>>;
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
  /** Clears search and every filter (the "No events match" button). */
  onClearFilters: () => void;
  // The list
  distributions: CashDistribution[];
  filteredEventCount: number;
  sortedEvents: CashDistribution[];
  eventCategories: EventCategory[];
  pendingPayments: PendingPayment[];
  onPendingPaymentsChange: (items: PendingPayment[]) => void;
  transactions: Transaction[];
  expenseCategories: string[];
  onAddEventExpense: (expense: Transaction) => void;
  expandedEventId: string | null;
  setExpandedEventId: Dispatch<SetStateAction<string | null>>;
  moreMenuEventId: string | null;
  setMoreMenuEventId: Dispatch<SetStateAction<string | null>>;
  startNew: () => void;
  openPayment: (event: CashDistribution, member: DistributionMember) => void;
  payAllPendingMembers: (event: CashDistribution) => void;
  deletePayment: (eventId: string, memberId: string, paymentId: string) => void;
  openEditEvent: (event: CashDistribution) => void;
  duplicateEvent: (event: CashDistribution) => void;
  deleteEvent: (id: string) => void;
}

/**
 * Event History: the heading and filters, the empty states and the list of
 * event cards. It keeps no state of its own: the screen owns what is open.
 */
export default function CashEventHistory({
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
  categoryLabel,
  onClearFilters,
  distributions,
  filteredEventCount,
  sortedEvents,
  eventCategories,
  pendingPayments,
  onPendingPaymentsChange,
  transactions,
  expenseCategories,
  onAddEventExpense,
  expandedEventId,
  setExpandedEventId,
  moreMenuEventId,
  setMoreMenuEventId,
  startNew,
  openPayment,
  payAllPendingMembers,
  deletePayment,
  openEditEvent,
  duplicateEvent,
  deleteEvent
}: Props) {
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
