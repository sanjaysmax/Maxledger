import { useState } from "react";
import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import type {
  Category,
  RecurrenceFrequency,
  RecurrenceUnit,
  RecurringEntry,
  TransactionType,
  UpiAccount
} from "../../types";
import {
  categoryPath,
  entryCategories,
  hasChildren
} from "../../services/categories/categoryTree";
import { today } from "../../services/money/format";
import { FREQUENCY_LABELS, UNIT_LABELS } from "../../services/planner/recurringLabels";
import { MAX_INTERVAL } from "../../services/planner/recurringModel";

const FREQUENCIES = Object.keys(FREQUENCY_LABELS) as RecurrenceFrequency[];
const UNITS = Object.keys(UNIT_LABELS) as RecurrenceUnit[];

/**
 * Categories for an entry type. Heading-only main categories are left out. The
 * category an entry already has stays selectable, so editing never silently
 * changes it.
 */
function categoryOptionsFor(
  categories: Category[],
  type: TransactionType,
  current: string
) {
  return [
    ...entryCategories(categories, type),
    ...categories.filter(
      item =>
        item.type === type && item.name === current && hasChildren(categories, item.id)
    )
  ];
}

/** The sheet's fields. Read back with FormData, so each input keeps its name. */
export default function RecurringFields({
  categories,
  accounts,
  entry
}: {
  categories: Category[];
  accounts: UpiAccount[];
  entry?: RecurringEntry;
}) {
  // Only what changes what else is shown: the type picks the categories, the
  // repeat picks whether the custom interval fields appear.
  const [type, setType] = useState<TransactionType>(entry?.type ?? "expense");
  const [category, setCategory] = useState(entry?.category ?? "");
  const [frequency, setFrequency] = useState<RecurrenceFrequency>(
    entry?.frequency ?? "monthly"
  );

  // The end date cannot be picked before the start date.
  const [startDate, setStartDate] = useState(entry?.startDate ?? today());

  const options = categoryOptionsFor(categories, type, category);
  // If the chosen category does not belong to this type, fall back to the first one.
  const chosenCategory = options.some(item => item.name === category)
    ? category
    : (options[0]?.name ?? "");

  return (
    <>
      <div className="mx-field">
        <label htmlFor="rec-name">Entry name</label>
        <input
          id="rec-name"
          name="name"
          defaultValue={entry?.name ?? ""}
          maxLength={60}
          placeholder="For example: House rent"
        />
      </div>

      <input type="hidden" name="type" value={type} />
      <div className="type-toggle" role="group" aria-label="Entry type">
        <button
          type="button"
          className={type === "income" ? "active income" : ""}
          aria-pressed={type === "income"}
          onClick={() => setType("income")}
        >
          <ArrowDownLeft size={18} strokeWidth={1.5} aria-hidden="true" /> Income
        </button>
        <button
          type="button"
          className={type === "expense" ? "active expense" : ""}
          aria-pressed={type === "expense"}
          onClick={() => setType("expense")}
        >
          <ArrowUpRight size={18} strokeWidth={1.5} aria-hidden="true" /> Expense
        </button>
      </div>

      <div className="mx-field">
        <label htmlFor="rec-amount">Amount (₹)</label>
        <input
          id="rec-amount"
          name="amount"
          type="number"
          min="0.01"
          step="0.01"
          inputMode="decimal"
          defaultValue={entry ? String(entry.amount) : undefined}
          placeholder="Enter amount"
        />
      </div>

      <div className="mx-field">
        <label htmlFor="rec-category">Category</label>
        <select
          id="rec-category"
          name="category"
          value={chosenCategory}
          onChange={event => setCategory(event.target.value)}
        >
          {options.length === 0 && <option value="">No {type} categories</option>}
          {options.map(item => (
            <option key={item.id} value={item.name}>
              {categoryPath(categories, item)}
            </option>
          ))}
        </select>
      </div>

      {accounts.length > 0 && (
        <>
          <div className="mx-field">
            <label htmlFor="rec-account">UPI account (optional)</label>
            <select
              id="rec-account"
              name="accountId"
              defaultValue={entry?.accountId ?? ""}
            >
              <option value="">None</option>
              {accounts.map(item => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>
        </>
      )}

      <div className="mx-field">
        <label htmlFor="rec-frequency">Repeats</label>
        <select
          id="rec-frequency"
          name="frequency"
          value={frequency}
          onChange={event => setFrequency(event.target.value as RecurrenceFrequency)}
        >
          {FREQUENCIES.map(item => (
            <option key={item} value={item}>
              {FREQUENCY_LABELS[item]}
            </option>
          ))}
        </select>
      </div>

      {frequency === "custom" && (
        <div className="rec-row">
          <div className="mx-field">
            <label htmlFor="rec-interval">Repeat every</label>
            <input
              id="rec-interval"
              name="interval"
              type="number"
              min="1"
              max={MAX_INTERVAL}
              step="1"
              inputMode="numeric"
              defaultValue={String(entry?.interval ?? 1)}
            />
          </div>
          <div className="mx-field">
            <label htmlFor="rec-unit">Unit</label>
            <select
              id="rec-unit"
              name="intervalUnit"
              defaultValue={entry?.intervalUnit ?? "days"}
            >
              {UNITS.map(item => (
                <option key={item} value={item}>
                  {UNIT_LABELS[item]}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      <div className="rec-row">
        <div className="mx-field">
          <label htmlFor="rec-start">Start date</label>
          <input
            id="rec-start"
            name="startDate"
            type="date"
            defaultValue={startDate}
            onChange={event => setStartDate(event.target.value)}
          />
        </div>
        <div className="mx-field">
          <label htmlFor="rec-end">End date (optional)</label>
          <input
            id="rec-end"
            name="endDate"
            type="date"
            defaultValue={entry?.endDate ?? ""}
            min={startDate || undefined}
          />
        </div>
      </div>

      <div className="mx-field">
        <label htmlFor="rec-mode">When it is due</label>
        <select id="rec-mode" name="mode" defaultValue={entry?.mode ?? "manual"}>
          <option value="manual">Ask me to confirm</option>
          <option value="automatic">Add automatically</option>
        </select>
      </div>

      <div className="mx-field">
        <label htmlFor="rec-notes">Notes (optional)</label>
        <input
          id="rec-notes"
          name="notes"
          defaultValue={entry?.notes ?? ""}
          maxLength={200}
        />
      </div>

      <p className="form-hint">
        This only saves the schedule. It is not counted as income or expense until a real
        transaction is created from it. A start date in the past creates the missed
        transactions for automatic entries, or lists them for you to confirm.
        {entry && " Changing the schedule recalculates the next due date from today."}
      </p>
    </>
  );
}
