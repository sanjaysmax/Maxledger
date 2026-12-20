import { entryCategories } from "../services/categoryTree";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import { Plus, Wallet, CheckCircle, X, Search, AlertTriangle } from "lucide-react";
import type { Category, EventClient, PendingPayment, PaymentReceipt } from "../types";
import { splitClients } from "../services/clientList";
import { confirmAction } from "../services/confirm";
import { labelWithEmoji } from "../services/emoji";
import { today } from "../services/format";
import { sumMoney } from "../services/money";
import { pendingEditProblem, type PendingPaymentEdit } from "../services/pendingEdit";
import {
  editChangesFromFields,
  isFormError,
  newPaymentFromFields,
  readPendingFields,
  receiptFromForm
} from "../services/pendingForm";
import {
  DEFAULT_INCOME_CATEGORY,
  plural,
  rupees as money
} from "../services/pendingView";
import CountUp from "./CountUp";
import { isReducedMotion } from "../services/motionPref";
import SuccessCheck from "./SuccessCheck";
import FilterChips from "./FilterChips";
import EmptyState from "./EmptyState";
import MoneyText from "./MoneyText";
import PendingCard from "./PendingCard";
import PendingSheet from "./PendingSheet";
import { PendingFields, ReceiveFields } from "./PendingFields";
import {
  RANGE_PRESETS,
  rangeForPreset,
  toIsoDate,
  type RangePreset
} from "../services/dateRanges";
import {
  localToday,
  outstandingAmount,
  pendingStatusKey,
  receivedTotal,
  remainingAmount
} from "../services/pendingMath";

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

/** Which form sheet is open. */
type SheetState = { kind: "add" } | { kind: "receive" | "edit"; id: string } | null;

// The card entrance plays once per app session, not on every visit.
let pendingEntrancePlayed = false;

// A payment belongs to the month of its expected receiving date. If that is
// not set it falls back to the event date, then to the day it was added.
const referenceDate = (payment: PendingPayment) =>
  payment.expectedDate ||
  payment.eventAttendedDate ||
  toIsoDate(new Date(payment.createdAt));

const statusOrder = [
  "current",
  "all",
  "pending",
  "partially_paid",
  "overdue",
  "paid",
  "cancelled"
] as const;

const statusLabels: Record<(typeof statusOrder)[number], string> = {
  current: "Pending now",
  all: "All",
  pending: "Pending",
  partially_paid: "Partially paid",
  overdue: "Overdue",
  paid: "Paid",
  cancelled: "Cancelled"
};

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
  const [sheet, setSheet] = useState<SheetState>(null);
  const [newClients, setNewClients] = useState<string[]>([]);
  const [editClients, setEditClients] = useState<string[]>([]);
  // Starts on payments that are still owed (pending, partly paid or overdue).
  const [filter, setFilter] = useState("current");
  const [search, setSearch] = useState("");
  const [datePreset, setDatePreset] = useState<RangePreset>("all");
  const receiveLock = useRef(false);
  const [entering, setEntering] = useState(
    () => !pendingEntrancePlayed && !isReducedMotion()
  );
  const [paidCheck, setPaidCheck] = useState<number | null>(null);
  const outstanding = outstandingAmount(payments);

  // The newest payments and callbacks, so the card handlers below never change
  // and the memoised cards are not redrawn because of them.
  const latest = useRef({ payments, onChange, onDelete });

  useEffect(() => {
    latest.current = { payments, onChange, onDelete };
  });

  useEffect(() => {
    if (!entering) return;

    pendingEntrancePlayed = true;
    const timer = window.setTimeout(() => setEntering(false), 900);
    return () => window.clearTimeout(timer);
  }, [entering]);

  // Only one sheet is open at a time. The sheet closes itself (Back button,
  // Escape, scrim, Cancel) and then calls closeSheet.
  function openAddForm() {
    setNewClients([]);
    setSheet({ kind: "add" });
  }

  const openReceiveForm = useCallback((id: string) => {
    setSheet({ kind: "receive", id });
  }, []);

  const openEditForm = useCallback((id: string) => {
    setEditClients(
      splitClients(latest.current.payments.find(item => item.id === id)?.clientName)
    );
    setSheet({ kind: "edit", id });
  }, []);

  const closeSheet = useCallback(() => setSheet(null), []);

  // "Pending payment" stays the default, then the person's own income categories.
  const incomeCategoryNames = [
    DEFAULT_INCOME_CATEGORY,
    ...entryCategories(categories, "income")
      .filter(item => item.name !== DEFAULT_INCOME_CATEGORY)
      .map(item => item.name)
  ];

  // A name that is not in the list falls back to the default.
  const pickCategory = (name: string) =>
    incomeCategoryNames.includes(name) ? name : DEFAULT_INCOME_CATEGORY;

  // Keeps a payment's saved category in the list even if that category was deleted later.
  const categoryOptionsFor = (payment: PendingPayment) =>
    payment.category && !incomeCategoryNames.includes(payment.category)
      ? [...incomeCategoryNames, payment.category]
      : incomeCategoryNames;

  // The category name with its emoji, for dropdowns. The saved value stays the plain name.
  const categoryLabel = (name: string) => labelWithEmoji(name, categories, "income");

  const remaining = remainingAmount;

  // The three sheet handlers return the message to show, or null once saved.
  function submitAdd(form: FormData): string | null {
    const result = newPaymentFromFields(readPendingFields(form), {
      pickCategory,
      id: crypto.randomUUID(),
      now: Date.now()
    });

    if (isFormError(result)) return result.error;

    onChange([result.payment, ...payments]);
    return null;
  }

  function submitReceive(id: string, form: FormData): string | null {
    const payment = payments.find(item => item.id === id);

    if (!payment) return "This payment is no longer in the list.";

    const result = receiptFromForm(form, payment, {
      pickCategory,
      id: crypto.randomUUID(),
      today: today(),
      formatMoney: money
    });

    if (isFormError(result)) return result.error;

    if (receiveLock.current) return null;
    receiveLock.current = true;
    window.setTimeout(() => {
      receiveLock.current = false;
    }, 800);

    onReceive(id, result.receipt, result.category);
    setPaidCheck(Date.now());
    return null;
  }

  function submitEdit(id: string, form: FormData): string | null {
    const payment = payments.find(item => item.id === id);

    if (!payment) return "This payment is no longer in the list.";

    const changes = editChangesFromFields(readPendingFields(form));
    const problem = pendingEditProblem(payment, changes);

    if (problem) return problem;

    onEdit(id, changes);
    return null;
  }

  const cancelPayment = useCallback(async (id: string) => {
    const { payments: current, onChange: save } = latest.current;
    const payment = current.find(item => item.id === id);
    if (!payment) return;

    const confirmed = await confirmAction(
      `Cancel the pending payment for ${payment.customerName}? Money already received stays recorded.`,
      {
        title: "Cancel payment",
        confirmLabel: "Cancel payment",
        cancelLabel: "Keep",
        danger: true
      }
    );

    if (!confirmed) return;

    // Read again: the list may have changed while the question was open.
    save(
      latest.current.payments.map(item =>
        item.id === id ? { ...item, status: "cancelled", updatedAt: Date.now() } : item
      )
    );
  }, []);

  const deletePayment = useCallback(async (id: string) => {
    const payment = latest.current.payments.find(item => item.id === id);
    if (!payment) return;

    const count = payment.receipts.length;

    const message =
      count > 0
        ? `Permanently delete the payment for ${payment.customerName}? ` +
          `This also removes its ${count} received payment${count === 1 ? "" : "s"} ` +
          `and the matching income ${count === 1 ? "entry" : "entries"} from your transactions.`
        : `Permanently delete the payment for ${payment.customerName}?`;

    const confirmed = await confirmAction(message, {
      title: "Delete payment",
      confirmLabel: "Delete",
      cancelLabel: "Keep",
      danger: true
    });

    if (!confirmed) return;

    latest.current.onDelete(id);
  }, []);

  // The box keeps up with every key press; the list follows when the phone is free.
  const deferredSearch = useDeferredValue(search);
  const query = deferredSearch.trim().toLowerCase();

  // Overdue depends on the day, so a new day recomputes the lists.
  const todayKey = localToday();

  // Status counts follow the date range and search, so each chip shows what it would give you.
  const { statusChips, filteredPayments } = useMemo(() => {
    const range = rangeForPreset(datePreset);

    const inDateRange = (payment: PendingPayment) => {
      if (datePreset === "all") return true;
      const date = referenceDate(payment);
      return date >= range.from && date <= range.to;
    };

    const matchesSearch = (payment: PendingPayment) =>
      !query ||
      payment.customerName.toLowerCase().includes(query) ||
      (payment.clientName || "").toLowerCase().includes(query) ||
      (payment.location || "").toLowerCase().includes(query) ||
      (payment.notes || "").toLowerCase().includes(query) ||
      String(payment.expectedAmount).includes(query);

    const baseList = payments.filter(
      payment => inDateRange(payment) && matchesSearch(payment)
    );

    // "current" means still owed: pending, partly paid or overdue.
    const matchesStatus = (payment: PendingPayment, id: string) => {
      if (id === "all") return true;
      const status = pendingStatusKey(payment);
      if (id === "current") return status !== "paid" && status !== "cancelled";
      return status === id;
    };

    const chips = statusOrder.map(id => ({
      id,
      label: statusLabels[id],
      count:
        id === "all"
          ? baseList.length
          : baseList.filter(payment => matchesStatus(payment, id)).length
    }));

    // Soonest expected receiving date first. Payments with no date go last.
    const shown = baseList
      .filter(payment => matchesStatus(payment, filter))
      .sort((x, y) => {
        if (x.expectedDate !== y.expectedDate) {
          if (!x.expectedDate) return 1;
          if (!y.expectedDate) return -1;
          return x.expectedDate.localeCompare(y.expectedDate);
        }
        return x.createdAt - y.createdAt;
      });

    return { statusChips: chips, filteredPayments: shown };
    // todayKey is read through pendingStatusKey, so it must trigger a recompute.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payments, datePreset, query, filter, todayKey]);

  // Describes what is on screen so the PDF header says what it contains.
  const exportLabel = [
    filter === "all"
      ? "All payments"
      : statusLabels[filter as (typeof statusOrder)[number]],
    datePreset === "all"
      ? ""
      : RANGE_PRESETS.find(preset => preset.id === datePreset)?.label || "",
    query ? `Search "${deferredSearch.trim()}"` : ""
  ]
    .filter(Boolean)
    .join(" · ");

  // Summary numbers ignore cancelled payments. "Overdue" includes partly paid
  // payments whose date has passed, so the number matches what is still owed late.
  const { lateCount, lateTotal, collectedTotal, billedTotal } = useMemo(() => {
    const active = payments.filter(payment => pendingStatusKey(payment) !== "cancelled");
    const late = active.filter(
      payment =>
        remainingAmount(payment) > 0 &&
        Boolean(payment.expectedDate) &&
        payment.expectedDate < localToday()
    );
    return {
      lateCount: late.length,
      lateTotal: sumMoney(late.map(remainingAmount)),
      collectedTotal: sumMoney(active.map(receivedTotal)),
      billedTotal: sumMoney(active.map(payment => payment.expectedAmount))
    };
    // todayKey is read through localToday, so a new day recomputes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payments, todayKey]);

  // The payment the receive or edit sheet is about.
  const sheetPayment =
    sheet && sheet.kind !== "add"
      ? payments.find(item => item.id === sheet.id)
      : undefined;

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

        <div className="pp-hero-stats">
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
            <em>of {money(billedTotal)}</em>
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
          value={filter as (typeof statusOrder)[number]}
          onChange={setFilter}
        />

        <div className="pp-listbar pp-toolbar">
          <p aria-live="polite">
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
          subtitle={`${sheetPayment.customerName} · ${money(remaining(sheetPayment))} still due`}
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

      {paidCheck !== null && (
        <SuccessCheck key={paidCheck} onDone={() => setPaidCheck(null)} />
      )}
    </section>
  );
}
