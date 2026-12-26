import { useState } from "react";
import { ReceiptText } from "lucide-react";
import EmptyState from "../shared/EmptyState";
import BillExportCard from "./BillExportCard";
import {
  billDraft,
  billEvents,
  draftToBill,
  draftTotal,
  isBadAmount,
  type BillDraft,
  type BillTextField
} from "../../services/cash/myBills";
import { formatDate, money } from "../../services/money/format";
import { exportMyBill } from "../../services/exports/myBillPdf";
import { showToast } from "../../services/ui/toast";
import type { CashDistribution, MyBill, Transaction } from "../../types";

const FIELDS: { key: BillTextField; label: string; type?: "date" | "time" }[] = [
  { key: "clientName", label: "Client name" },
  { key: "eventName", label: "Event name" },
  { key: "location", label: "Location" },
  { key: "date", label: "Date", type: "date" },
  { key: "inTime", label: "In time", type: "time" },
  { key: "outTime", label: "Out time", type: "time" }
];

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
  const [edit, setEdit] = useState<BillDraft | null>(null);
  const draft = edit ?? billDraft(event, saved);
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
          <strong>{draft.eventName}</strong>
          <small>
            {[draft.clientName, draft.date && formatDate(draft.date)]
              .filter(Boolean)
              .join(" · ")}
          </small>
        </span>
        <span className="mb-sum">{money(draftTotal(draft))}</span>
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
            inputMode="decimal"
            value={draft.myAmount}
            aria-invalid={isBadAmount(draft.myAmount)}
            onChange={e => setEdit({ ...draft, myAmount: e.target.value })}
          />
        </label>

        {draft.members.map((member, index) => (
          <div className="mb-member" key={member.id}>
            <input
              aria-label={`Member ${index + 1} name`}
              value={member.name}
              onChange={e => setMember(member.id, "name", e.target.value)}
            />
            <input
              aria-label={`Member ${index + 1} amount`}
              inputMode="decimal"
              placeholder="Amount"
              value={member.amount}
              aria-invalid={isBadAmount(member.amount)}
              onChange={e => setMember(member.id, "amount", e.target.value)}
            />
          </div>
        ))}

        <p className="mb-total">
          <span>Total Bill</span>
          <strong>{money(draftTotal(draft))}</strong>
        </p>

        {bad && (
          <p className="mb-error" role="alert">
            Enter amounts above 0, or leave them blank.
          </p>
        )}

        <button type="submit" className="mb-save" disabled={!edit || bad}>
          Save bill
        </button>
        {/* A cleared text box follows the event in the PDF, as it does on saving. */}
        <button
          type="button"
          className="mb-export"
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

/** My Bills: a bill per unsettled event. Saving it changes no money in the ledger. */
export default function MyBills({
  distributions,
  transactions,
  bills,
  onSave
}: {
  distributions: CashDistribution[];
  transactions: Transaction[];
  bills: MyBill[];
  onSave: (bill: MyBill) => void;
}) {
  const events = billEvents(distributions, transactions);

  if (events.length === 0) {
    return (
      <EmptyState
        icon={<ReceiptText size={28} strokeWidth={1.5} />}
        title="No bills to show"
        hint="Events with an unpaid member, or wallet money still to receive, appear here."
      />
    );
  }

  return (
    <div className="mb-list">
      {events.map(event => (
        <BillCard
          key={event.id}
          event={event}
          saved={bills.find(bill => bill.id === event.id)}
          onSave={onSave}
        />
      ))}
      <BillExportCard events={events} bills={bills} />
    </div>
  );
}
