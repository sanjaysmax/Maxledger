import { useMemo } from "react";
import CashCategoryManager from "./CashCategoryManager";
import CashClientManager from "./CashClientManager";
import CashEventHistory from "./CashEventHistory";
import CashEventForm from "./CashEventForm";
import CashExportCard from "./CashExportCard";
import CashPaymentSheet from "./CashPaymentSheet";
import CashReports from "./CashReports";
import CashTeamManager from "./CashTeamManager";
import CountUp from "./CountUp";
import MoneyText from "./MoneyText";
import { useCashEventActions } from "../hooks/useCashEventActions";
import { useCashEventFilters } from "../hooks/useCashEventFilters";
import { useCashEventForm } from "../hooks/useCashEventForm";
import { useCashExport } from "../hooks/useCashExport";
import { useCashLists } from "../hooks/useCashLists";
import { useCashReports } from "../hooks/useCashReports";
import { useStableCallback } from "../hooks/useStableCallback";
import { categoryNames } from "../services/eventCategories";
import { totalsForEvents } from "../services/cashReportData";
import { labelWithEmoji } from "../services/emoji";
import { money } from "../services/format";
import type {
  CashDistribution,
  EventCategory,
  PendingPayment,
  TeamMember,
  EventClient,
  Transaction
} from "../types";
import { isReducedMotion } from "../services/motionPref";

interface Props {
  distributions: CashDistribution[];
  teamMembers: TeamMember[];
  eventCategories: EventCategory[];
  onCategoriesChange: (
    categories: EventCategory[],
    distributions: CashDistribution[]
  ) => void;
  eventClients: EventClient[];
  /** `payments` is given when a rename must reach pending payments too. */
  onClientsChange: (
    clients: EventClient[],
    distributions: CashDistribution[],
    payments?: PendingPayment[]
  ) => void;
  onDistributionsChange: (items: CashDistribution[]) => void;
  onTeamMembersChange: (items: TeamMember[]) => void;
  /** Customer payments, so an event can be linked to the money it earned. */
  pendingPayments: PendingPayment[];
  onPendingPaymentsChange: (items: PendingPayment[]) => void;
  /** Ledger transactions, for expenses linked to an event. */
  transactions: Transaction[];
  expenseCategories: string[];
  onAddEventExpense: (expense: Transaction) => void;
}

export default function CashDistribution({
  distributions,
  teamMembers,
  eventCategories,
  onCategoriesChange,
  eventClients,
  onClientsChange,
  onDistributionsChange,
  onTeamMembersChange,
  pendingPayments,
  onPendingPaymentsChange,
  transactions,
  expenseCategories,
  onAddEventExpense
}: Props) {
  const stats = useMemo(() => totalsForEvents(distributions), [distributions]);

  const categoryChoices = useMemo(
    () => categoryNames(eventCategories),
    [eventCategories]
  );

  // The category name with its emoji, for dropdowns. The saved value stays the plain name.
  const categoryLabel = (name: string) => labelWithEmoji(name, eventCategories);

  const {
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
  } = useCashEventFilters({ distributions, teamMembers });

  const {
    formOpen,
    editingId,
    eventName,
    setEventName,
    eventDate,
    setEventDate,
    expectedDate,
    setExpectedDate,
    selectedClients,
    setSelectedClients,
    location,
    setLocation,
    category,
    setCategory,
    customCategory,
    setCustomCategory,
    inTime,
    setInTime,
    outTime,
    setOutTime,
    notes,
    setNotes,
    split,
    setSplit,
    total,
    setTotal,
    selected,
    setSelected,
    amounts,
    setAmounts,
    newMemberName,
    setNewMemberName,
    memberSearch,
    setMemberSearch,
    customTotal,
    resetForm,
    startNew,
    openEditEvent,
    toggleMember,
    addTeamMember,
    saveEvent
  } = useCashEventForm({
    distributions,
    teamMembers,
    categoryChoices,
    onDistributionsChange,
    onTeamMembersChange
  });

  const {
    exportMode,
    setExportMode,
    exportContent,
    setExportContent,
    exportTeamAmounts,
    setExportTeamAmounts,
    exportPeriodChoice,
    setExportPeriodChoice,
    exportDay,
    setExportDay,
    exportMonth,
    setExportMonth,
    exportYear,
    setExportYear,
    exportFrom,
    setExportFrom,
    exportTo,
    setExportTo,
    exportCategories,
    setExportCategories,
    exportMemberId,
    setExportMemberId,
    exportClients,
    setExportClients,
    exportMemberOptions,
    exportSelection,
    exportTeamCount,
    exportPeriodInvalid,
    exportNeedsChoice,
    runExport
  } = useCashExport({ distributions, teamMembers });

  const {
    reportTab,
    setReportTab,
    periodMode,
    setPeriodMode,
    selectedMonth,
    setSelectedMonth,
    selectedYear,
    setSelectedYear,
    selectedDay,
    setSelectedDay,
    customFrom,
    setCustomFrom,
    customTo,
    setCustomTo,
    reportSearch,
    setReportSearch,
    periodRange,
    periodPayments,
    periodSummary,
    yearOptions,
    filteredMemberReports
  } = useCashReports({ distributions, teamMembers });

  const {
    expandedEventId,
    setExpandedEventId,
    moreMenuEventId,
    setMoreMenuEventId,
    paymentTarget,
    setPaymentTarget,
    stableOpenPayment,
    stablePayAll,
    stableDeletePayment,
    stableDuplicate,
    stableDelete
  } = useCashEventActions({ distributions, onDistributionsChange });

  const {
    categoryCounts,
    clientCounts,
    saveTeamMemberEdit,
    deleteTeamMember,
    addClient,
    createClientFromForm,
    saveClientEdit,
    deleteClient,
    addCategory,
    saveCategoryEdit,
    deleteCategory
  } = useCashLists({
    distributions,
    teamMembers,
    eventCategories,
    eventClients,
    pendingPayments,
    onCategoriesChange,
    onClientsChange,
    onTeamMembersChange,
    setSelected,
    setSelectedClients,
    category,
    setCategory,
    categoryFilter,
    setCategoryFilter
  });

  const stableOpenEdit = useStableCallback(openEditEvent);

  function scrollToExport() {
    const reduce = isReducedMotion();

    document.getElementById("cash-export")?.scrollIntoView({
      behavior: reduce ? "auto" : "smooth",
      block: "start"
    });
  }

  const collectedPercent =
    stats.allocated > 0 ? Math.min(100, (stats.paid / stats.allocated) * 100) : 0;

  return (
    <div className="cash-page-midnight cash7">
      <header className="cash-header">
        <div className="cash-muted">
          Track event payments, team allocations and pending balances.
        </div>
        <div className="cash-actions">
          <button
            type="button"
            className="cash-button cash-button-primary"
            aria-expanded={formOpen}
            aria-controls={formOpen ? "cash-event-form" : undefined}
            onClick={startNew}
          >
            + New Event
          </button>
          <button type="button" className="cash-button" onClick={scrollToExport}>
            Export
          </button>
        </div>
      </header>

      <div
        className="cx-hero mx-card mx-card--hero"
        role="region"
        aria-label="Cash summary"
      >
        <p className="cx-eyebrow">Total Pending</p>
        <strong className="cx-hero-amount">
          <CountUp value={stats.pending} id="cash-pending">
            {shown => (
              <MoneyText
                text={money(shown)}
                sizeFrom={money(stats.pending)}
                className="mx-money--display"
              />
            )}
          </CountUp>
        </strong>

        <div className="cx-collect" role="group" aria-label="Collection progress">
          <div className="cx-collect-row">
            <span>Collected</span>
            <strong>
              {stats.allocated > 0 ? `${collectedPercent.toFixed(0)}%` : "—"}
            </strong>
          </div>
          <div
            className="cx-bar"
            role="progressbar"
            aria-label="Collected so far"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(collectedPercent)}
          >
            <span
              className="cx-bar-fill mx-grow-x"
              style={{ width: `${collectedPercent}%` }}
            />
          </div>
        </div>

        <div className="cx-hero-stats">
          <div className="cx-stat mx-card-inner">
            <span>Total Allocated</span>
            <strong>
              <CountUp value={stats.allocated} id="cash-allocated">
                {shown => (
                  <MoneyText text={money(shown)} sizeFrom={money(stats.allocated)} />
                )}
              </CountUp>
            </strong>
          </div>
          <div className="cx-stat mx-card-inner">
            <span>Total Paid</span>
            <strong className="cx-paid">
              <CountUp value={stats.paid} id="cash-paid">
                {shown => <MoneyText text={money(shown)} sizeFrom={money(stats.paid)} />}
              </CountUp>
            </strong>
          </div>
        </div>
      </div>

      {/* Event form */}
      {formOpen && (
        <CashEventForm
          editingId={editingId}
          eventName={eventName}
          setEventName={setEventName}
          eventDate={eventDate}
          setEventDate={setEventDate}
          expectedDate={expectedDate}
          setExpectedDate={setExpectedDate}
          location={location}
          setLocation={setLocation}
          category={category}
          setCategory={setCategory}
          customCategory={customCategory}
          setCustomCategory={setCustomCategory}
          categoryChoices={categoryChoices}
          categoryLabel={categoryLabel}
          inTime={inTime}
          setInTime={setInTime}
          outTime={outTime}
          setOutTime={setOutTime}
          notes={notes}
          setNotes={setNotes}
          split={split}
          setSplit={setSplit}
          total={total}
          setTotal={setTotal}
          customTotal={customTotal}
          eventClients={eventClients}
          selectedClients={selectedClients}
          setSelectedClients={setSelectedClients}
          onCreateClient={createClientFromForm}
          teamMembers={teamMembers}
          selected={selected}
          amounts={amounts}
          setAmounts={setAmounts}
          memberSearch={memberSearch}
          setMemberSearch={setMemberSearch}
          newMemberName={newMemberName}
          setNewMemberName={setNewMemberName}
          onAddTeamMember={addTeamMember}
          onToggleMember={toggleMember}
          onSave={saveEvent}
          onCancel={resetForm}
        />
      )}

      {/* EVENT HISTORY */}
      <CashEventHistory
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
        distributions={distributions}
        sortedEvents={sortedEvents}
        eventCategories={eventCategories}
        pendingPayments={pendingPayments}
        onPendingPaymentsChange={onPendingPaymentsChange}
        transactions={transactions}
        expenseCategories={expenseCategories}
        onAddEventExpense={onAddEventExpense}
        expandedEventId={expandedEventId}
        setExpandedEventId={setExpandedEventId}
        moreMenuEventId={moreMenuEventId}
        setMoreMenuEventId={setMoreMenuEventId}
        startNew={startNew}
        openPayment={stableOpenPayment}
        payAllPendingMembers={stablePayAll}
        deletePayment={stableDeletePayment}
        openEditEvent={stableOpenEdit}
        duplicateEvent={stableDuplicate}
        deleteEvent={stableDelete}
        filteredEventCount={filteredEvents.length}
        onClearFilters={clearAllFilters}
      />
      {/* EXPORT (bottom of page) */}
      <CashExportCard
        exportContent={exportContent}
        setExportContent={setExportContent}
        exportTeamAmounts={exportTeamAmounts}
        setExportTeamAmounts={setExportTeamAmounts}
        exportMode={exportMode}
        setExportMode={setExportMode}
        categoryChoices={categoryChoices}
        categoryLabel={categoryLabel}
        exportCategories={exportCategories}
        setExportCategories={setExportCategories}
        eventClients={eventClients}
        exportClients={exportClients}
        setExportClients={setExportClients}
        exportMemberId={exportMemberId}
        setExportMemberId={setExportMemberId}
        exportMemberOptions={exportMemberOptions}
        exportPeriodChoice={exportPeriodChoice}
        setExportPeriodChoice={setExportPeriodChoice}
        exportDay={exportDay}
        setExportDay={setExportDay}
        exportMonth={exportMonth}
        setExportMonth={setExportMonth}
        exportYear={exportYear}
        setExportYear={setExportYear}
        yearOptions={yearOptions}
        exportFrom={exportFrom}
        setExportFrom={setExportFrom}
        exportTo={exportTo}
        setExportTo={setExportTo}
        exportPeriodInvalid={exportPeriodInvalid}
        exportNeedsChoice={exportNeedsChoice}
        exportTeamCount={exportTeamCount}
        exportEventCount={exportSelection.events.length}
        exportLabel={exportSelection.label}
        runExport={runExport}
      />
      <CashReports
        reportTab={reportTab}
        setReportTab={setReportTab}
        filteredMemberReports={filteredMemberReports}
        reportSearch={reportSearch}
        setReportSearch={setReportSearch}
        periodMode={periodMode}
        setPeriodMode={setPeriodMode}
        selectedDay={selectedDay}
        setSelectedDay={setSelectedDay}
        selectedMonth={selectedMonth}
        setSelectedMonth={setSelectedMonth}
        selectedYear={selectedYear}
        setSelectedYear={setSelectedYear}
        yearOptions={yearOptions}
        customFrom={customFrom}
        setCustomFrom={setCustomFrom}
        customTo={customTo}
        setCustomTo={setCustomTo}
        periodRange={periodRange}
        periodSummary={periodSummary}
        periodPaymentCount={periodPayments.length}
      />
      {/* Team, client and category lists live together, closed until needed. */}
      <details className="cash-manage" id="cash-manage">
        <summary>
          <span className="cash-manage-title">
            <strong>Manage lists</strong>
            <small>
              {teamMembers.length} team · {eventClients.length} clients ·{" "}
              {eventCategories.length} categories
            </small>
          </span>
        </summary>
        {/* Team member management */}
        <CashTeamManager
          teamMembers={teamMembers}
          search={memberSearch}
          onSearchChange={setMemberSearch}
          onRename={saveTeamMemberEdit}
          onDelete={deleteTeamMember}
        />
        {/* Client management */}
        <CashClientManager
          clients={eventClients}
          counts={clientCounts}
          onAdd={addClient}
          onRename={saveClientEdit}
          onDelete={deleteClient}
        />
        {/* Category management */}
        <CashCategoryManager
          categories={eventCategories}
          counts={categoryCounts}
          labelFor={categoryLabel}
          onAdd={addCategory}
          onRename={saveCategoryEdit}
          onDelete={deleteCategory}
        />
      </details>

      {/* Record Payment: a bottom sheet, the same as the add / edit transaction sheet */}
      {paymentTarget && (
        <CashPaymentSheet
          key={paymentTarget.key}
          distributions={distributions}
          eventId={paymentTarget.eventId}
          memberId={paymentTarget.memberId}
          initialAmount={paymentTarget.initialAmount}
          onDistributionsChange={onDistributionsChange}
          onClosed={() => setPaymentTarget(null)}
        />
      )}
    </div>
  );
}
