import { useState } from "react";
import { ReceiptText } from "lucide-react";
import EmptyState from "../shared/EmptyState";
import MoneyText from "../shared/MoneyText";
import BillExportCard from "./BillExportCard";
import {
  billDraft,
  billEvents,
  billTotal,
  draftToBill,
  draftTotal,
  isBadAmount,
  pendingDate,
  restoreDraft,
  settledEvents,
  unlinkedPending,
  type BillDraft,
  type BillTextField
} from "../../services/cash/myBills";
import { formatDate, money } from "../../services/money/format";
import { parseAllocation } from "../../services/money/amountInput";
import { sumMoney } from "../../services/money/money";
import { splitClients } from "../../services/cash/clientList";
import {
  PENDING_STATUS_LABELS,
  pendingStatusKey,
  remainingAmount
} from "../../services/pending/pendingMath";
import { exportMyBill } from "../../services/exports/myBillPdf";
import { showToast } from "../../services/ui/toast";
import type { CashDistribution, MyBill, PendingPayment, Transaction } from "../../types";

const FIELDS: { key: BillTextField; label: string; type?: "date" | "time" }[] = [
  { key: "clientName", label: "Client name" },
  { key: "eventName", label: "Event name" },
  { key: "location", label: "Location" },
  { key: "date", label: "Date", type: "date" },
  { key: "inTime", label: "In time", type: "time" },
  { key: "outTime", label: "Out time", type: "time" }
];

// Outlives the screen, so typing survives a tab switch. Closing the app clears it.
const unsaved = new Map<string, BillDraft>();

export const forgetUnsavedBills = () => unsaved.clear();

function BillCard({
  event,
  saved,
  onSave
}: {
  event: CashDistribution;
  saved?: MyBill;
  onSave: (bill: MyBill) => void;
}) {
  // Null until something is typed, so the boxes follow the event and synced edits.
  const [edit, setState] = useState(() => unsaved.get(event.id) ?? null);
  const current = billDraft(event, saved);
  const draft = edit ? restoreDraft(current, edit) : current;
  const setEdit = (next: BillDraft | null) => {
    if (next) unsaved.set(event.id, next);
    else unsaved.delete(event.id);
    setState(next);
  };
  const bad =
    isBadAmount(draft.myAmount) ||
    draft.members.some(member => isBadAmount(member.amount));

  const setMember = (id: string, key: "name" | "amount", value: string) =>
    setEdit({
      ...draft,
      members: draft.members.map(member =>
        member.id === id ? { ...member, [key]: value } : member
      )
    });

  return (
    <details className="mb-bill mx-card">
      <summary>
        <span className="mb-title">
          <strong>{draft.eventName.trim() || event.eventName}</strong>
          <small>
            {[draft.clientName, draft.date && formatDate(draft.date)]
              .filter(Boolean)
              .join(" · ")}
          </small>
        </span>
        <span className="mb-end">
          <MoneyText text={money(draftTotal(draft))} className="mb-sum" />
          <span
            className={`mx-badge ${
              edit
                ? "mx-badge--warn mb-unsaved"
                : saved
                  ? "mx-badge--ok mb-saved"
                  : "mb-blank"
            }`}
          >
            {edit ? "Unsaved" : saved ? "Saved" : "Not filled"}
          </span>
        </span>
      </summary>

      <form
        noValidate
        onSubmit={e => {
          e.preventDefault();
          if (bad) return;
          onSave(draftToBill(event, draft, saved?.createdAt ?? Date.now()));
          setEdit(null);
          showToast("Bill saved");
        }}
      >
        <div className="mb-grid">
          {FIELDS.map(field => (
            <label key={field.key}>
              {field.label}
              <input
                className="mx-input"
                type={field.type || "text"}
                value={draft[field.key]}
                onChange={e => setEdit({ ...draft, [field.key]: e.target.value })}
              />
            </label>
          ))}
        </div>

        <label>
          My payment
          <input
            className="mx-input"
            inputMode="decimal"
            value={draft.myAmount}
            aria-invalid={isBadAmount(draft.myAmount)}
            onChange={e => setEdit({ ...draft, myAmount: e.target.value })}
          />
        </label>

        {draft.members.map((member, index) => (
          <div className="mb-member" key={member.id}>
            <input
              className="mx-input"
              aria-label={`Member ${index + 1} name`}
              value={member.name}
              onChange={e => setMember(member.id, "name", e.target.value)}
            />
            <input
              className="mx-input"
              aria-label={`Member ${index + 1} amount`}
              inputMode="decimal"
              placeholder="Amount"
              value={member.amount}
              aria-invalid={isBadAmount(member.amount)}
              onChange={e => setMember(member.id, "amount", e.target.value)}
            />
            {/* Drafts list members in the event's order. */}
            {event.members[index].allocatedAmount > 0 &&
              parseAllocation(member.amount) !== event.members[index].allocatedAmount && (
                <button
                  type="button"
                  className="mx-btn mx-btn--secondary mx-btn--sm mb-fill"
                  aria-label={`Fill member ${index + 1} with ${money(event.members[index].allocatedAmount)}`}
                  onClick={() =>
                    setMember(
                      member.id,
                      "amount",
                      String(event.members[index].allocatedAmount)
                    )
                  }
                >
                  Allocated {money(event.members[index].allocatedAmount)} · Use
                </button>
              )}
          </div>
        ))}

        <label>
          Notes (optional)
          <textarea
            className="mx-input"
            maxLength={500}
            value={draft.note}
            onChange={e => setEdit({ ...draft, note: e.target.value })}
          />
        </label>

        <p className="mb-total">
          <span>Total Bill</span>
          <strong>
            <MoneyText text={money(draftTotal(draft))} />
          </strong>
        </p>

        {bad && (
          <p className="mb-error" role="alert">
            Enter amounts above 0 with up to 2 decimals, or leave them blank.
          </p>
        )}

        <button
          type="submit"
          className="mx-btn mx-btn--primary mx-btn--block"
          disabled={!edit || bad}
        >
          Save bill
        </button>
        {/* A cleared text box follows the event in the PDF, as it does on saving. */}
        <button
          type="button"
          className="mx-btn mx-btn--secondary mx-btn--block"
          disabled={bad}
          onClick={() =>
            void exportMyBill(billDraft(event, draftToBill(event, draft, 0)))
          }
        >
          Export PDF
        </button>
      </form>
    </details>
  );
}

function PendingRow({ payment }: { payment: PendingPayment }) {
  return (
    <div className="mb-pending mx-card">
      <span className="mb-title">
        <strong>{payment.customerName}</strong>
        <small>
          {[
            payment.clientName,
            payment.expectedDate && `Expected ${formatDate(payment.expectedDate)}`
          ]
            .filter(Boolean)
            .join(" · ")}
        </small>
      </span>
      <span className="mb-end">
        <MoneyText text={money(remainingAmount(payment))} className="mb-sum mb-owed" />
        <span className="mx-badge mx-badge--warn">
          {PENDING_STATUS_LABELS[pendingStatusKey(payment)]}
        </span>
      </span>
    </div>
  );
}

/**
 * My Bills: a bill per unsettled event, then the pending payments no event
 * covers. Saving a bill changes no money in the ledger.
 */
export default function MyBills({
  distributions,
  transactions,
  bills,
  payments = [],
  onSave
}: {
  distributions: CashDistribution[];
  transactions: Transaction[];
  bills: MyBill[];
  payments?: PendingPayment[];
  onSave: (bill: MyBill) => void;
}) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<"all" | "events" | "pending">("all");
  const [client, setClient] = useState("");
  const [month, setMonth] = useState("");
  const events = billEvents(distributions, transactions, payments);

  const settled = settledEvents(distributions, bills, events);

  const pending = unlinkedPending(payments, distributions);

  if (events.length === 0 && settled.length === 0 && pending.length === 0) {
    return (
      <EmptyState
        icon={<ReceiptText size={28} strokeWidth={1.5} />}
        title="No bills to show"
        hint="Events with an unpaid member or wallet money still to receive, and pending payments not linked to an event, appear here."
      />
    );
  }

  const savedFor = (id: string) => bills.find(bill => bill.id === id);
  const needle = query.trim().toLowerCase();
  const filtering = Boolean(needle || client || month);
  const fits = (words: (string | undefined)[], clients = "", date = "") =>
    words.some(value => (value || "").toLowerCase().includes(needle)) &&
    (!client || splitClients(clients).some(name => name.toLowerCase() === client)) &&
    date.startsWith(month);
  const matches = (event: CashDistribution) => {
    const text = billDraft(event, savedFor(event.id));
    return fits(
      [text.eventName, text.clientName, text.location],
      text.clientName,
      text.date
    );
  };
  const shown = events.filter(matches);
  const shownSettled = settled.filter(matches);
  const shownPending = pending.filter(payment =>
    fits(
      [payment.customerName, payment.clientName, payment.location],
      payment.clientName,
      pendingDate(payment)
    )
  );
  // Keyed in lower case, so one client written two ways is listed once.
  const clientNames = new Map(
    [
      ...[...events, ...settled].map(
        event => billDraft(event, savedFor(event.id)).clientName
      ),
      ...pending.map(payment => payment.clientName)
    ]
      .flatMap(splitClients)
      .map(name => [name.toLowerCase(), name])
  );
  const card = (event: CashDistribution) => (
    <BillCard key={event.id} event={event} saved={savedFor(event.id)} onSave={onSave} />
  );
  const savedTotal = sumMoney(
    shown.map(event => {
      const bill = savedFor(event.id);
      return bill ? billTotal(bill) : 0;
    })
  );

  return (
    <div className="mb-list mx-rise-in">
      <BillExportCard events={events} settled={settled} bills={bills} pending={pending} />
      <div className="mb-chips" role="group" aria-label="Show">
        {(
          [
            ["all", "All"],
            ["events", "Event bills"],
            ["pending", "Pending"]
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            className="mx-chip"
            aria-pressed={kind === value}
            onClick={() => setKind(value)}
          >
            {label}
          </button>
        ))}
      </div>
      <input
        type="search"
        className="mx-input"
        aria-label="Search bills"
        placeholder="Search event, client or location"
        value={query}
        onChange={e => setQuery(e.target.value)}
      />
      <div className="mb-filters">
        <label>
          Client
          <select
            className="mx-input"
            value={client}
            onChange={e => setClient(e.target.value)}
          >
            <option value="">All clients</option>
            {[...clientNames]
              .sort((a, b) => a[1].localeCompare(b[1]))
              .map(([key, name]) => (
                <option key={key} value={key}>
                  {name}
                </option>
              ))}
          </select>
        </label>
        <label>
          Month
          <input
            className="mx-input"
            type="month"
            value={month}
            onChange={e => setMonth(e.target.value)}
          />
        </label>
      </div>
      {filtering && (
        <button
          type="button"
          className="mx-btn mx-btn--secondary mx-btn--sm"
          onClick={() => {
            setQuery("");
            setClient("");
            setMonth("");
          }}
        >
          Clear filters
        </button>
      )}
      {kind !== "pending" && (
        <>
          <p className="mb-overview">
            <span>
              {filtering ? `${shown.length} of ${events.length}` : events.length}{" "}
              {events.length === 1 ? "bill" : "bills"}
            </span>
            <span>
              Saved total <strong>{money(savedTotal)}</strong>
            </span>
          </p>
          {shown.length === 0 && (
            <p className="mb-none">
              {filtering ? "No open bills match your filters." : "No open bills."}
            </p>
          )}
        </>
      )}
      {kind === "pending" && shownPending.length === 0 && (
        <p className="mb-none">
          {filtering
            ? "No pending payments match your filters."
            : "No unlinked pending payments."}
        </p>
      )}
      {kind !== "pending" && shown.map(card)}
      {kind !== "events" && pending.length > 0 && (
        <>
          <p className="mb-overview">
            <span>
              Pending payments (
              {filtering ? `${shownPending.length} of ${pending.length}` : pending.length}
              )
            </span>
            <span>
              Still due{" "}
              <strong>{money(sumMoney(shownPending.map(remainingAmount)))}</strong>
            </span>
          </p>
          {shownPending.map(payment => (
            <PendingRow key={payment.id} payment={payment} />
          ))}
        </>
      )}
      {kind !== "pending" && settled.length > 0 && (
        <details className="mb-settled">
          <summary>
            Settled ({filtering ? `${shownSettled.length} of ` : ""}
            {settled.length})
          </summary>
          <div className="mb-list">{shownSettled.map(card)}</div>
        </details>
      )}
    </div>
  );
}
