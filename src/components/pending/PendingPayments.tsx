import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Plus, Wallet, CheckCircle, X, Search, AlertTriangle } from "lucide-react";
import type { Category, EventClient, PendingPayment, PaymentReceipt } from "../../types";
import { plural } from "../../services/money/format";
import { sumMoney } from "../../services/money/money";
import { type PendingPaymentEdit } from "../../services/pending/pendingEdit";
import { rupees as money } from "../../services/pending/pendingView";
import { usePendingRemovals } from "../../hooks/pending/usePendingRemovals";
import { usePendingSheets } from "../../hooks/pending/usePendingSheets";
import CountUp from "../shared/CountUp";
import { isReducedMotion } from "../../services/ui/motionPref";
import SuccessCheck from "../shared/SuccessCheck";
import FilterChips from "../shared/FilterChips";
import EmptyState from "../shared/EmptyState";
import MoneyText from "../shared/MoneyText";
import PendingCard from "./PendingCard";
import PendingSheet from "../shared/PendingSheet";
import { PendingFields, ReceiveFields } from "./PendingFields";
import { RANGE_PRESETS, type RangePreset } from "../../services/dates/dateRanges";
import { useToday } from "../../hooks/shared/useToday";
import {
  buildPendingList,
  PENDING_FILTER_LABELS,
  type PendingFilterId
} from "../../services/pending/pendingList";
import {
  outstandingAmount,
  pendingStatusKey,
  receivedTotal,
  remainingAmount
} from "../../services/pending/pendingMath";

interface Props {
  payments: PendingPayment[];
  onChange: (payments: PendingPayment[]) => void;
  /** Income categories the money can be filed under. Optional. */
  categories?: Category[];
  /** Saved clients, offered as tick boxes. */
  eventClients: EventClient[];
  /** Saves a client that is not in the list yet. */
  onCreateClient: (name: string) => void;
  /** The category is the income category chosen for the money received. */
  onReceive: (paymentId: string, receipt: PaymentReceipt, category?: string) => void;
  /** Corrects a payment's details. Money already received is not changed. */
  onEdit: (paymentId: string, changes: PendingPaymentEdit) => void;
  /** Permanently removes a pending payment and the income it created. */
  onDelete: (paymentId: string) => void;
  /** Receives the payments currently shown. */
  onExportExcel?: (payments: PendingPayment[]) => void;
  /** Receives the payments currently shown and a label describing the filters. */
  onExportPdf?: (payments: PendingPayment[], label: string) => void;
  /** Receives the payments currently shown. */
  onExportCsv?: (payments: PendingPayment[]) => void;
}

// A stable empty list, so the memoised cards do not see a new array on every render.
const NO_CATEGORIES: Category[] = [];

// The card entrance plays once per app session, not on every visit.
let pendingEntrancePlayed = false;

export default function PendingPayments({
  payments,
  categories = NO_CATEGORIES,
  eventClients,
  onCreateClient,
  onChange,
  onReceive,
  onEdit,
  onDelete,
  onExportExcel,
  onExportPdf,
  onExportCsv
}: Props) {
  // Starts on payments that are still owed (pending, partly paid or overdue).
  const [filter, setFilter] = useState<PendingFilterId>("current");
  const [search, setSearch] = useState("");
  const [datePreset, setDatePreset] = useState<RangePreset>("all");
  const [entering, setEntering] = useState(
    () => !pendingEntrancePlayed && !isReducedMotion()
  );
  const outstanding = outstandingAmount(payments);

  const {
    sheet,
    sheetPayment,
    newClients,
    setNewClients,
    editClients,
    setEditClients,
    paidCheck,
    clearPaidCheck,
    openAddForm,
    openReceiveForm,
    openEditForm,
    closeSheet,
    incomeCategoryNames,
    categoryOptionsFor,
    categoryLabel,
    submitAdd,
    submitReceive,
    submitEdit
  } = usePendingSheets({
    payments,
    categories,
    onChange,
    onReceive,
    onEdit
  });
  const { cancelPayment, deletePayment } = usePendingRemovals({
    payments,
    onChange,
    onDelete
  });

  useEffect(() => {
    if (!entering) return;

    pendingEntrancePlayed = true;
    const timer = window.setTimeout(() => setEntering(false), 900);
    return () => window.clearTimeout(timer);
  }, [entering]);

  // The box keeps up with every key press; the list follows when the phone is free.
  const deferredSearch = useDeferredValue(search);
  const query = deferredSearch.trim().toLowerCase();

  // Overdue depends on the day. useToday changes at midnight, so lists, cards
  // and totals update without a reload.
  const todayKey = useToday();

  const { statusChips, filteredPayments } = useMemo(
    () => buildPendingList({ payments, datePreset, query, filter, today: todayKey }),
    [payments, datePreset, query, filter, todayKey]
  );

  // Describes what is on screen so the PDF header says what it contains.
  const exportLabel = [
    filter === "all" ? "All payments" : PENDING_FILTER_LABELS[filter],
    datePreset === "all"
      ? ""
      : RANGE_PRESETS.find(preset => preset.id === datePreset)?.label || "",
    query ? `Search "${deferredSearch.trim()}"` : ""
  ]
    .filter(Boolean)
    .join(" · ");

  // Overdue and billed ignore cancelled payments; money received on them still
  // counts as collected. "Overdue" includes partly paid payments whose date has
  // passed, so the number matches what is still owed late.
  const { lateCount, lateTotal, collectedTotal, billedTotal, fromCancelled } =
    useMemo(() => {
      const active = payments.filter(
        payment => pendingStatusKey(payment, todayKey) !== "cancelled"
      );
      const late = active.filter(
        payment =>
          remainingAmount(payment) > 0 &&
          Boolean(payment.expectedDate) &&
          payment.expectedDate < todayKey
      );
      return {
        lateCount: late.length,
        lateTotal: sumMoney(late.map(remainingAmount)),
        collectedTotal: sumMoney(payments.map(receivedTotal)),
        fromCancelled: sumMoney(
          payments
            .filter(payment => pendingStatusKey(payment, todayKey) === "cancelled")
            .map(receivedTotal)
        ),
        billedTotal: sumMoney(active.map(payment => payment.expectedAmount))
      };
    }, [payments, todayKey]);

  return (
    <section className="pending-module pp">
      <div className="pp-hero mx-card mx-card--hero">
        <div className="pp-hero-top">
          <div>
            <span className="pp-eyebrow">Outstanding amount</span>
            <p className="pp-hero-amount">
              <span className="mx-sr-only">{money(outstanding)}</span>
              <span aria-hidden="true">
                <CountUp value={outstanding} id="pending-outstanding">
                  {shown => (
                    <MoneyText
                      text={money(shown)}
                      sizeFrom={money(outstanding)}
                      className="mx-money--display"
                    />
                  )}
                </CountUp>
              </span>
            </p>
            <span
              className={`double-rule${entering ? " mx-grow-x" : ""}`}
              aria-hidden="true"
            />
          </div>

          <button
            type="button"
            className="pp-add mx-btn mx-btn--primary"
            onClick={openAddForm}
          >
            <Plus size={18} strokeWidth={1.5} /> Add
          </button>
        </div>

        <div
          className={`pp-hero-stats${
            [money(lateTotal), money(collectedTotal)].some(text => text.length > 11)
              ? " pp-hero-stats--wide"
              : ""
          }`}
        >
          <div
            className={`pp-stat mx-card-inner${lateCount > 0 ? " pp-stat-alert" : ""}`}
          >
            <span>
              {lateCount > 0 && (
                <AlertTriangle size={14} strokeWidth={1.5} aria-hidden="true" />
              )}
              Past due
            </span>
            <strong>
              <MoneyText text={money(lateTotal)} className="mx-money--fit" />
            </strong>
            <em>{lateCount === 0 ? "Nothing past due" : plural(lateCount, "payment")}</em>
          </div>

          <div className="pp-stat mx-card-inner">
            <span>Collected</span>
            <strong>
              <MoneyText text={money(collectedTotal)} className="mx-money--fit" />
            </strong>
            <em>
              of {money(billedTotal)}
              {fromCancelled > 0 && ` + ${money(fromCancelled)} from cancelled`}
            </em>
          </div>
        </div>
      </div>

      <div className="pp-filters">
        <div className="transaction-search">
          <Search size={18} strokeWidth={1.5} aria-hidden="true" />
          <input
            aria-label="Search pending payments"
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder="Search payments"
          />
          {search && (
            <button type="button" aria-label="Clear search" onClick={() => setSearch("")}>
              <X size={18} strokeWidth={1.5} />
            </button>
          )}
        </div>

        <FilterChips
          label="Payment status"
          chips={statusChips}
          value={filter}
          onChange={setFilter}
        />

        <div className="pp-listbar pp-toolbar">
          <p aria-live="polite" aria-atomic="true">
            {filteredPayments.length === payments.length
              ? plural(payments.length, "payment")
              : `${filteredPayments.length} of ${payments.length} payments`}
          </p>

          <label className="pp-month">
            <span className="mx-sr-only">Month (by expected date)</span>
            <select
              value={datePreset}
              onChange={event => setDatePreset(event.target.value as RangePreset)}
            >
              {RANGE_PRESETS.filter(preset => preset.id !== "last-30").map(preset => (
                <option key={preset.id} value={preset.id}>
                  {preset.label}
                </option>
              ))}
            </select>
          </label>

          <div className="pp-export" role="group" aria-label="Export shown payments">
            <span className="pp-export-label" aria-hidden="true">
              Export
            </span>

            {onExportExcel && (
              <button
                type="button"
                aria-label={`Export ${plural(filteredPayments.length, "shown payment")} to Excel`}
                onClick={() => onExportExcel(filteredPayments)}
                disabled={filteredPayments.length === 0}
              >
                Excel
              </button>
            )}

            {onExportCsv && (
              <button
                type="button"
                aria-label={`Export ${plural(filteredPayments.length, "shown payment")} to CSV`}
                onClick={() => onExportCsv(filteredPayments)}
                disabled={filteredPayments.length === 0}
              >
                CSV
              </button>
            )}

            {onExportPdf && (
              <button
                type="button"
                aria-label={`Export ${plural(filteredPayments.length, "shown payment")} to PDF`}
                onClick={() => onExportPdf(filteredPayments, exportLabel)}
                disabled={filteredPayments.length === 0}
              >
                PDF
              </button>
            )}
          </div>
        </div>
      </div>

      <div className={`pending-list${entering ? " mx-stagger" : ""}`}>
        {filteredPayments.length === 0 ? (
          payments.length === 0 ? (
            <EmptyState
              icon={<Wallet />}
              title="No pending payments"
              hint="Add a payment to track money owed to you."
              actionLabel="Add payment"
              onAction={openAddForm}
            />
          ) : filter === "current" && !query && datePreset === "all" ? (
            <EmptyState
              icon={<CheckCircle />}
              title="Nothing pending right now"
              hint="Every payment has been received or cancelled."
              actionLabel="Show all payments"
              onAction={() => setFilter("all")}
            />
          ) : (
            <EmptyState
              icon={<Search />}
              title="No matching payments"
              hint="Nothing fits the current search or filters."
              actionLabel="Clear filters"
              onAction={() => {
                setSearch("");
                setFilter("all");
                setDatePreset("all");
              }}
            />
          )
        ) : (
          filteredPayments.map((payment, index) => (
            <PendingCard
              key={payment.id}
              payment={payment}
              today={todayKey}
              categories={categories}
              rise={entering && index < 6}
              onReceive={openReceiveForm}
              onEdit={openEditForm}
              onCancel={cancelPayment}
              onDelete={deletePayment}
            />
          ))
        )}
      </div>
      {sheet?.kind === "add" && (
        <PendingSheet
          key="add"
          title="New pending payment"
          submitLabel="Save pending payment"
          onSubmit={submitAdd}
          onClosed={closeSheet}
        >
          <PendingFields
            idPrefix="pending-new"
            category={{ options: incomeCategoryNames, label: categoryLabel }}
            eventClients={eventClients}
            selectedClients={newClients}
            onClientsChange={setNewClients}
            onCreateClient={onCreateClient}
          />
        </PendingSheet>
      )}

      {sheet?.kind === "receive" && sheetPayment && (
        <PendingSheet
          key={`receive-${sheetPayment.id}`}
          title="Record received amount"
          subtitle={`${sheetPayment.customerName} · ${money(remainingAmount(sheetPayment))} still due`}
          submitLabel="Confirm received"
          onSubmit={form => submitReceive(sheetPayment.id, form)}
          onClosed={closeSheet}
        >
          <ReceiveFields
            payment={sheetPayment}
            category={{ options: categoryOptionsFor(sheetPayment), label: categoryLabel }}
          />
        </PendingSheet>
      )}

      {sheet?.kind === "edit" && sheetPayment && (
        <PendingSheet
          key={`edit-${sheetPayment.id}`}
          title="Edit payment"
          subtitle={sheetPayment.customerName}
          submitLabel="Save changes"
          onSubmit={form => submitEdit(sheetPayment.id, form)}
          onClosed={closeSheet}
        >
          <PendingFields
            idPrefix="pending-edit"
            payment={sheetPayment}
            category={{ options: categoryOptionsFor(sheetPayment), label: categoryLabel }}
            eventClients={eventClients}
            selectedClients={editClients}
            onClientsChange={setEditClients}
            onCreateClient={onCreateClient}
          />

          <p className="form-hint">Money already received is not changed.</p>
        </PendingSheet>
      )}

      {paidCheck !== null && <SuccessCheck key={paidCheck} onDone={clearPaidCheck} />}
    </section>
  );
}
