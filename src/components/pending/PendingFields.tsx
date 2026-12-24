import type { EventClient, PendingPayment } from "../../types";
import ClientPicker from "../shared/ClientPicker";
import { receivedTotal, remainingAmount } from "../../services/pending/pendingMath";
import { DEFAULT_INCOME_CATEGORY, rupees } from "../../services/pending/pendingView";
import { today } from "../../services/money/format";

interface CategoryProps {
  options: string[];
  label: (name: string) => string;
}

interface FieldsProps {
  /** Makes element ids unique, e.g. "pending-new" or "pending-edit". */
  idPrefix: string;
  /** Set when editing: the fields start with this payment's values. */
  payment?: PendingPayment;
  category: CategoryProps;
  eventClients: EventClient[];
  selectedClients: string[];
  onClientsChange: (names: string[]) => void;
  onCreateClient: (name: string) => void;
}

/**
 * The fields the add and edit sheets share. They are read back with FormData
 * (see readPendingFields), so every input keeps its `name`.
 */
export function PendingFields({
  idPrefix,
  payment,
  category,
  eventClients,
  selectedClients,
  onClientsChange,
  onCreateClient
}: FieldsProps) {
  const id = (name: string) => `${idPrefix}-${name}`;
  // A saved payment can never be edited below what was already received.
  const minAmount = payment ? Math.max(0.01, receivedTotal(payment)) : 0.01;

  return (
    <>
      <div className="mx-field">
        <label htmlFor={id("name")}>Customer or event name</label>
        <input
          id={id("name")}
          name="customerName"
          required
          maxLength={100}
          placeholder="Customer / Event"
          defaultValue={payment?.customerName}
        />
      </div>

      <div className="mx-field">
        <label htmlFor={id("amount")}>Expected amount (₹)</label>
        <input
          id={id("amount")}
          name="expectedAmount"
          type="number"
          min={minAmount}
          step="0.01"
          inputMode="decimal"
          required
          defaultValue={payment?.expectedAmount}
        />
      </div>

      <div className="mx-field">
        <label htmlFor={id("event-date")}>Event attended date</label>
        <input
          id={id("event-date")}
          name="eventAttendedDate"
          type="date"
          defaultValue={payment?.eventAttendedDate || ""}
        />
      </div>

      <div className="mx-field">
        <label htmlFor={id("expected-date")}>Expected receiving date (optional)</label>
        <input
          id={id("expected-date")}
          name="expectedDate"
          type="date"
          defaultValue={payment?.expectedDate || ""}
        />
      </div>

      <ClientPicker
        idPrefix={id("client")}
        fieldName="clientName"
        clients={eventClients}
        selected={selectedClients}
        onChange={onClientsChange}
        onCreate={onCreateClient}
      />

      <div className="mx-field">
        <label htmlFor={id("location")}>Location (optional)</label>
        <input
          id={id("location")}
          name="location"
          maxLength={120}
          placeholder="Event location"
          defaultValue={payment?.location || ""}
        />
      </div>

      <div className="form-two-col">
        <div className="mx-field">
          <label htmlFor={id("in-time")}>In time</label>
          <input
            id={id("in-time")}
            name="inTime"
            type="time"
            defaultValue={payment?.inTime || ""}
          />
        </div>

        <div className="mx-field">
          <label htmlFor={id("out-time")}>Out time</label>
          <input
            id={id("out-time")}
            name="outTime"
            type="time"
            defaultValue={payment?.outTime || ""}
          />
        </div>
      </div>

      <div className="mx-field">
        <label htmlFor={id("category")}>Income category</label>
        <select
          id={id("category")}
          name="category"
          defaultValue={payment?.category || DEFAULT_INCOME_CATEGORY}
        >
          {category.options.map(name => (
            <option key={name} value={name}>
              {category.label(name)}
            </option>
          ))}
        </select>
      </div>

      <div className="mx-field">
        <label htmlFor={id("notes")}>Notes</label>
        <input
          id={id("notes")}
          name="notes"
          maxLength={300}
          placeholder="Optional notes"
          defaultValue={payment?.notes || ""}
        />
      </div>
    </>
  );
}

interface ReceiveProps {
  payment: PendingPayment;
  category: CategoryProps;
}

/** The fields of the Record received sheet. */
export function ReceiveFields({ payment, category }: ReceiveProps) {
  const remaining = remainingAmount(payment);

  return (
    <>
      <div className="mx-field">
        <label htmlFor="pending-received-amount">Amount received (₹)</label>
        <input
          id="pending-received-amount"
          name="amount"
          type="number"
          min="0.01"
          max={remaining}
          step="0.01"
          inputMode="decimal"
          required
          defaultValue={remaining}
        />
        <p className="form-hint">
          {rupees(remaining)} is still due. Lower the amount for a part payment.
        </p>
      </div>

      <div className="mx-field">
        <label htmlFor="pending-received-date">Date received</label>
        <input
          id="pending-received-date"
          name="receivedDate"
          type="date"
          defaultValue={today()}
          max={today()}
          required
        />
      </div>

      <div className="mx-field">
        <label htmlFor="pending-received-category">Income category</label>
        <select
          id="pending-received-category"
          name="category"
          defaultValue={payment.category || DEFAULT_INCOME_CATEGORY}
        >
          {category.options.map(name => (
            <option key={name} value={name}>
              {category.label(name)}
            </option>
          ))}
        </select>
      </div>

      <div className="mx-field">
        <label htmlFor="pending-received-method">Payment method</label>
        <select id="pending-received-method" name="method">
          <option>UPI</option>
          <option>Bank transfer</option>
          <option>Cash</option>
          <option>Other</option>
        </select>
      </div>

      <div className="mx-field">
        <label htmlFor="pending-received-notes">Notes</label>
        <input id="pending-received-notes" name="notes" maxLength={200} />
      </div>
    </>
  );
}
