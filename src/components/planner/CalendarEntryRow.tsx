import { useRef, useState, type FormEvent } from "react";
import {
  KIND_COLOUR,
  KIND_LABEL,
  type CalendarColour,
  type CalendarEntry
} from "../../services/planner/financialCalendar";
import { eventAllocated, eventPaid } from "../../services/cash/distributionMath";
import { formatDate, money, moneyFromPaise } from "../../services/money/format";
import { remainingAmount } from "../../services/pending/pendingMath";
import { isValidIsoDate, parseMoney } from "../../services/money/validation";
import type { CalendarProps } from "./FinancialCalendar";
import { FREQUENCY } from "../../services/planner/financialCalendar";

export function Dot({ colour }: { colour: CalendarColour }) {
  return <span className={`pc-dot pc-${colour}`} aria-hidden="true" />;
}

interface DetailProps extends CalendarProps {
  entry: CalendarEntry;
  today: string;
}

function EntryDetail(props: DetailProps) {
  const {
    entry,
    today,
    transactions,
    pendingPayments,
    recurringEntries,
    cashDistributions
  } = props;
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const lock = useRef(false);

  if (entry.ref.type === "transaction") {
    const item = transactions.find(row => row.id === entry.ref.id);

    if (!item)
      return <p className="pl-muted">This transaction is no longer available.</p>;

    return (
      <div className="pc-detail">
        <dl>
          <div>
            <dt>Date</dt>
            <dd>{formatDate(item.date)}</dd>
          </div>
          <div>
            <dt>Category</dt>
            <dd>{item.category}</dd>
          </div>
          {item.notes && (
            <div>
              <dt>Notes</dt>
              <dd>{item.notes}</dd>
            </div>
          )}
        </dl>

        <button
          type="button"
          className="pc-action"
          onClick={() => props.onOpenTransaction(item.id)}
        >
          Open in Home
        </button>
      </div>
    );
  }

  if (entry.ref.type === "pending") {
    const payment = pendingPayments.find(row => row.id === entry.ref.id);

    if (!payment) return <p className="pl-muted">This payment is no longer available.</p>;

    const remaining = remainingAmount(payment);
    const canReceive = payment.status !== "cancelled" && remaining > 0;

    function submit(event: FormEvent<HTMLFormElement>) {
      event.preventDefault();

      if (!payment) return;

      const form = new FormData(event.currentTarget);
      const amount = parseMoney(form.get("amount"));
      const receivedDate = String(form.get("receivedDate") || "");

      if (amount === null) return setError("Enter an amount above 0.");
      if (amount > remainingAmount(payment)) {
        return setError(`Only ${money(remainingAmount(payment))} is still due.`);
      }
      if (!isValidIsoDate(receivedDate) || receivedDate > today) {
        return setError("Choose the date you received it. It cannot be in the future.");
      }

      if (lock.current) return;
      lock.current = true;
      window.setTimeout(() => {
        lock.current = false;
      }, 800);

      props.onReceive(payment.id, {
        id: crypto.randomUUID(),
        amount,
        method: String(form.get("method") || "Other"),
        receivedDate,
        notes: ""
      });

      setError("");
      setDone(`Recorded ${money(amount)} received from ${payment.customerName}.`);
    }

    return (
      <div className="pc-detail">
        <dl>
          <div>
            <dt>Name</dt>
            <dd>{payment.customerName}</dd>
          </div>
          <div>
            <dt>Expected</dt>
            <dd>
              {money(payment.expectedAmount)} on {formatDate(payment.expectedDate)}
            </dd>
          </div>
          <div>
            <dt>Still due</dt>
            <dd>{money(remaining)}</dd>
          </div>
          {payment.clientName && (
            <div>
              <dt>Client</dt>
              <dd>{payment.clientName}</dd>
            </div>
          )}
          {payment.location && (
            <div>
              <dt>Place</dt>
              <dd>{payment.location}</dd>
            </div>
          )}
        </dl>

        {payment.receipts.length > 0 && (
          <ul className="pl-list">
            {payment.receipts.map(receipt => (
              <li key={receipt.id}>
                <div>
                  <strong>{formatDate(receipt.receivedDate)}</strong>
                  <small>{receipt.method}</small>
                </div>
                <span className="pl-in">+{money(receipt.amount)}</span>
              </li>
            ))}
          </ul>
        )}

        {done && (
          <p className="pl-notice" role="status">
            {done}
          </p>
        )}

        {canReceive && !done && (
          <form className="pc-form" onSubmit={submit}>
            <label>
              Amount received
              <input name="amount" inputMode="decimal" defaultValue={String(remaining)} />
            </label>

            <label>
              Date received
              <input type="date" name="receivedDate" defaultValue={today} max={today} />
            </label>

            <label>
              Payment method
              <select name="method">
                <option>UPI</option>
                <option>Bank transfer</option>
                <option>Cash</option>
                <option>Other</option>
              </select>
            </label>

            {error && (
              <p className="pl-notice" role="alert">
                {error}
              </p>
            )}

            <button type="submit" className="pc-action pc-primary">
              Confirm received
            </button>
          </form>
        )}
      </div>
    );
  }

  if (entry.ref.type === "recurring") {
    const item = recurringEntries?.find(row => row.id === entry.ref.id);

    if (!item)
      return <p className="pl-muted">This recurring entry is no longer available.</p>;

    return (
      <div className="pc-detail">
        <dl>
          <div>
            <dt>Amount</dt>
            <dd>{money(item.amount)}</dd>
          </div>
          <div>
            <dt>Repeats</dt>
            <dd>{FREQUENCY[item.frequency]}</dd>
          </div>
          <div>
            <dt>This occurrence</dt>
            <dd>{formatDate(entry.ref.dueDate)}</dd>
          </div>
          <div>
            <dt>Mode</dt>
            <dd>
              {item.mode === "automatic"
                ? "Recorded automatically"
                : "You confirm each time"}
            </dd>
          </div>
          {item.notes && (
            <div>
              <dt>Notes</dt>
              <dd>{item.notes}</dd>
            </div>
          )}
        </dl>

        <p className="pl-muted">
          Confirm or skip it in Budgets. Nothing is recorded from here.
        </p>
      </div>
    );
  }

  if (entry.ref.type === "budget") {
    return (
      <div className="pc-detail">
        <p className="pl-muted">{entry.detail}. Change it in Budgets.</p>
      </div>
    );
  }

  const event = cashDistributions?.find(
    row => row.id === (entry.ref.parentId ?? entry.ref.id)
  );

  if (!event) return <p className="pl-muted">This event is no longer available.</p>;

  return (
    <div className="pc-detail">
      <dl>
        <div>
          <dt>Event</dt>
          <dd>{event.eventName}</dd>
        </div>
        <div>
          <dt>Date</dt>
          <dd>{formatDate(event.eventAttendedDate)}</dd>
        </div>
        {event.clientName && (
          <div>
            <dt>Client</dt>
            <dd>{event.clientName}</dd>
          </div>
        )}
        {event.location && (
          <div>
            <dt>Place</dt>
            <dd>{event.location}</dd>
          </div>
        )}
        <div>
          <dt>Team</dt>
          <dd>
            {event.members.length} members, {money(eventPaid(event))} paid of{" "}
            {money(eventAllocated(event))}
          </dd>
        </div>
      </dl>

      <p className="pl-muted">Manage payments in Distribution.</p>
    </div>
  );
}

export function EntryRow(
  props: DetailProps & { open: boolean; onToggle: () => void; showDate: boolean }
) {
  const { entry, open, onToggle, showDate } = props;
  const colour = KIND_COLOUR[entry.kind];
  const sign = entry.flow === "income" ? "+" : entry.flow === "expense" ? "-" : "";

  return (
    <li className={`pc-entry ${open ? "pc-open" : ""}`}>
      <button
        type="button"
        className="pc-entry-head"
        aria-expanded={open}
        onClick={onToggle}
      >
        <Dot colour={colour} />

        <span className="pc-entry-text">
          <strong>{entry.label}</strong>
          <small>
            {KIND_LABEL[entry.kind]}
            {showDate ? `, ${formatDate(entry.date)}` : ""}
            {entry.overdue ? ", overdue" : ""}
            {!entry.recorded && entry.kind !== "budget" ? ", not recorded yet" : ""}
          </small>
          <small>{entry.detail}</small>
        </span>

        {entry.amountPaise !== null && entry.kind !== "event" && (
          <span
            className={
              entry.flow === "income" ? "pl-in" : entry.flow === "expense" ? "pl-out" : ""
            }
          >
            {sign}
            {moneyFromPaise(entry.amountPaise)}
          </span>
        )}
      </button>

      {open && <EntryDetail {...props} />}
    </li>
  );
}
