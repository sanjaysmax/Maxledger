import { useMemo } from "react";
import CashCategoryManager from "./CashCategoryManager";
import CashClientManager from "./CashClientManager";
import CashEventHistory from "./CashEventHistory";
import CashEventForm from "./CashEventForm";
import CashExportCard from "./CashExportCard";
import CashPaymentSheet from "./CashPaymentSheet";
import CashReports from "./CashReports";
import CashTeamManager from "./CashTeamManager";
import CountUp from "../shared/CountUp";
import MoneyText from "../shared/MoneyText";
import { useCashEventActions } from "../../hooks/cash/useCashEventActions";
import { useCashEventFilters } from "../../hooks/cash/useCashEventFilters";
import { useCashEventForm } from "../../hooks/cash/useCashEventForm";
import { useCashExport } from "../../hooks/cash/useCashExport";
import { useCashLists } from "../../hooks/cash/useCashLists";
import { useCashReports } from "../../hooks/cash/useCashReports";
import { useStableCallback } from "../../hooks/shared/useStableCallback";
import { categoryNames } from "../../services/cash/eventCategories";
import { totalsForEvents } from "../../services/cash/cashReportData";
import { labelWithEmoji } from "../../services/categories/emoji";
import { money } from "../../services/money/format";
import type {
  CashDistribution,
  EventCategory,
  PendingPayment,
  TeamMember,
  EventClient,
  Transaction
} from "../../types";
import { isReducedMotion } from "../../services/ui/motionPref";

import type { WalletEntriesHandler } from "../../hooks/cash/useCashEventActions";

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
  onWalletEntries: WalletEntriesHandler;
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
  onAddEventExpense,
  onWalletEntries
}: Props) {
  const stats = useMemo(() => totalsForEvents(distributions), [distributions]);

  const categoryChoices = useMemo(
    () => categoryNames(eventCategories),
    [eventCategories]
  );

  // The category name with its emoji, for dropdowns. The saved value stays the plain name.
  const categoryLabel = (name: string) => labelWithEmoji(name, eventCategories);

  const filters = useCashEventFilters({
    distributions,
    teamMembers,
    transactions,
    pendingPayments
  });
  const categoryFilter = filters.values.category;

  const form = useCashEventForm({
    distributions,
    teamMembers,
    categoryChoices,
    onDistributionsChange,
    onTeamMembersChange
  });
  const { formOpen, startNew, openEditEvent, member, setMember } = form;

  const exporter = useCashExport({ distributions, teamMembers });
  const reports = useCashReports({ distributions, teamMembers });
  const actions = useCashEventActions({
    distributions,
    onDistributionsChange,
    onWalletEntries
  });
  const { paymentTarget } = actions.open;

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
    setSelected: next => form.set("selected", next),
    setSelectedClients: next => form.set("selectedClients", next),
    category: form.values.category,
    setCategory: next => form.set("category", next),
    categoryFilter,
    setCategoryFilter: next => filters.set("category", next)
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
          form={form}
          categoryChoices={categoryChoices}
          categoryLabel={categoryLabel}
          eventClients={eventClients}
          teamMembers={teamMembers}
          onCreateClient={createClientFromForm}
        />
      )}

      {/* EVENT HISTORY */}
      <CashEventHistory
        filters={filters}
        actions={actions}
        teamMembers={teamMembers}
        categoryChoices={categoryChoices}
        categoryLabel={categoryLabel}
        distributions={distributions}
        eventCategories={eventCategories}
        pendingPayments={pendingPayments}
        onPendingPaymentsChange={onPendingPaymentsChange}
        transactions={transactions}
        expenseCategories={expenseCategories}
        onAddEventExpense={onAddEventExpense}
        startNew={startNew}
        openEditEvent={stableOpenEdit}
      />
      {/* EXPORT (bottom of page) */}
      <CashExportCard
        exporter={exporter}
        categoryChoices={categoryChoices}
        categoryLabel={categoryLabel}
        eventClients={eventClients}
        yearOptions={reports.yearOptions}
      />
      <CashReports reports={reports} />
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
          search={member.search}
          onSearchChange={text => setMember("search", text)}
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
          receivePaymentId={paymentTarget.receivePaymentId}
          transactions={transactions}
          onWalletEntries={onWalletEntries}
          onClosed={() => actions.set("paymentTarget", null)}
        />
      )}
    </div>
  );
}
