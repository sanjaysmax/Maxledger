import { categoryPath, entryCategories, hasChildren } from "../services/categoryTree";
import { memo, useMemo, useState } from "react";
import { useToday } from "../hooks/useToday";
import { useStableCallback } from "../hooks/useStableCallback";
import { useRecurringEntrance } from "../hooks/useRecurringEntrance";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  Check,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  Search,
  Trash2,
  X
} from "lucide-react";
import type {
  Category,
  RecurrenceFrequency,
  RecurrenceUnit,
  RecurringEntry,
  RecurringMode,
  RecurringStatus,
  TransactionType,
  UpiAccount
} from "../types";
import { today, money, formatDate } from "../services/format";
import { isValidIsoDate, parseMoney } from "../services/validation";
import {
  addDays,
  firstDueDate,
  monthlyEquivalent,
  nextOccurrenceOnOrAfter,
  resumeSchedule
} from "../services/recurrence";
import { MAX_INTERVAL, normalizeRecurringEntry } from "../services/recurringModel";
import { dueForConfirmation } from "../services/recurringGenerate";
import { upcomingEntries } from "../services/recurringView";
import { confirmAction } from "../services/confirm";
import FilterChips from "./FilterChips";
import EmptyState from "./EmptyState";
import PendingSheet from "./PendingSheet";
import MoneyText from "./MoneyText";

interface Props {
  entries: RecurringEntry[];
  categories: Category[];
  accounts: UpiAccount[];
  onChange: (entries: RecurringEntry[]) => void;
  /** Confirm one due occurrence: creates its transaction and moves the entry on. */
  onConfirm: (entryId: string, dueDate: string) => void;
  /** Skip one due occurrence: no transaction is created. */
  onSkip: (entryId: string, dueDate: string) => void;
}

type StatusFilter = RecurringStatus;

const FREQUENCY_LABELS: Record<RecurrenceFrequency, string> = {
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
  quarterly: "Quarterly (every 3 months)",
  half_yearly: "Half-yearly (every 6 months)",
  yearly: "Yearly",
  custom: "Custom interval"
};

const UNIT_LABELS: Record<RecurrenceUnit, string> = {
  days: "Days",
  weeks: "Weeks",
  months: "Months",
  years: "Years"
};

const FREQUENCIES = Object.keys(FREQUENCY_LABELS) as RecurrenceFrequency[];
const UNITS = Object.keys(UNIT_LABELS) as RecurrenceUnit[];
const UPCOMING_DAYS = 30;

// Search and the status chips only help once the list is long enough to need them.
// Below this, every entry is shown, with its status on the row.
const RECURRING_TOOLS_MIN = 6;

const STATUS_ORDER: Record<RecurringStatus, number> = {
  active: 0,
  paused: 1,
  completed: 2
};

function describeFrequency(item: RecurringEntry): string {
  if (item.frequency !== "custom") return FREQUENCY_LABELS[item.frequency].split(" (")[0];

  const unit = (item.intervalUnit ?? "days").slice(0, -1);
  const count = item.interval ?? 1;

  return count === 1 ? `Every ${unit}` : `Every ${count} ${unit}s`;
}

/** Whole days from `from` to `to` (both "YYYY-MM-DD"). Negative means past. */
function daysBetween(from: string, to: string): number {
  const day = (iso: string) => {
    const [year, month, date] = iso.split("-").map(Number);
    return Math.round(Date.UTC(year, month - 1, date) / 86400000);
  };

  return day(to) - day(from);
}

/** The next-due line: how soon it is, how urgent it looks, and the date. */
const STATUS_LABEL: Record<RecurringStatus, string> = {
  active: "Active",
  paused: "Paused",
  completed: "Completed"
};

/** Overdue is red and due-soon is amber; both also say so in words. */
const NEXT_BADGE = { late: "mx-badge--bad", soon: "mx-badge--warn", calm: "" } as const;

function nextDueInfo(
  nextDueDate: string,
  todayText: string
): { text: string; tone: "late" | "soon" | "calm" } {
  const days = daysBetween(todayText, nextDueDate);
  const date = formatDate(nextDueDate);

  if (Number.isNaN(days)) return { text: `Next ${date}`, tone: "calm" };
  if (days < 0) {
    return {
      text: `Overdue by ${-days} day${days === -1 ? "" : "s"} · ${date}`,
      tone: "late"
    };
  }
  if (days === 0) return { text: `Due today · ${date}`, tone: "soon" };
  if (days === 1) return { text: `Tomorrow · ${date}`, tone: "soon" };
  if (days <= 7) return { text: `In ${days} days · ${date}`, tone: "soon" };

  return { text: `Next ${date}`, tone: "calm" };
}

/** Which form is open: a new entry, or one being changed. */
type RecurringSheet = { kind: "add" } | { kind: "edit"; entry: RecurringEntry };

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

export default function RecurringEntries({
  entries,
  categories,
  accounts,
  onChange,
  onConfirm,
  onSkip
}: Props) {
  const [sheet, setSheet] = useState<RecurringSheet | null>(null);

  // First visit of the session only: the blocks rise in one after another
  // (existing mx-rise-in and mx-stagger). Never replays, off in Reduced motion.
  const entering = useRecurringEntrance();
  const rise = entering ? " mx-rise-in" : "";
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("active");

  // Changes at local midnight, so due and overdue wording never goes stale.
  const todayText = useToday();

  const counts = useMemo(() => {
    const result: Record<RecurringStatus, number> = {
      active: 0,
      paused: 0,
      completed: 0
    };
    entries.forEach(item => {
      result[item.status] += 1;
    });
    return result;
  }, [entries]);

  // Expected amounts: planned figures only, never added to real income or expenses.
  const expected = useMemo(() => {
    let income = 0;
    let expense = 0;

    entries
      .filter(item => item.status === "active")
      .forEach(item => {
        if (item.type === "income") income += monthlyEquivalent(item);
        else expense += monthlyEquivalent(item);
      });

    return { income, expense };
  }, [entries]);

  const dueNow = useMemo(
    () => dueForConfirmation(entries, todayText),
    [entries, todayText]
  );

  // Entries under "Waiting for you" are not repeated in "Upcoming".
  const upcoming = useMemo(
    () =>
      upcomingEntries(
        entries,
        todayText,
        UPCOMING_DAYS,
        5,
        new Set(dueNow.map(item => item.entry.id))
      ),
    [entries, todayText, dueNow]
  );

  const showTools = entries.length >= RECURRING_TOOLS_MIN;

  const visible = useMemo(() => {
    const query = showTools ? search.trim().toLowerCase() : "";

    return entries
      .filter(item => !showTools || item.status === statusFilter)
      .filter(
        item =>
          !query ||
          item.name.toLowerCase().includes(query) ||
          item.category.toLowerCase().includes(query) ||
          (item.notes ?? "").toLowerCase().includes(query)
      )
      .sort((a, b) => {
        // Without the status chips, active entries come first.
        if (!showTools && a.status !== b.status) {
          return STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
        }

        // Soonest due first; entries with no next date go last.
        if (a.nextDueDate === b.nextDueDate) return a.name.localeCompare(b.name);
        if (a.nextDueDate === "") return 1;
        if (b.nextDueDate === "") return -1;

        return a.nextDueDate.localeCompare(b.nextDueDate);
      });
  }, [entries, statusFilter, search, showTools]);

  /** Saves the sheet. Returns the message to show in it, or null when saved. */
  function saveEntry(form: FormData): string | null {
    const text = (key: string) => String(form.get(key) ?? "");
    const editingId = sheet?.kind === "edit" ? sheet.entry.id : null;

    const cleanName = text("name").trim();
    const type: TransactionType = text("type") === "income" ? "income" : "expense";
    const value = parseMoney(text("amount"));
    const frequency = text("frequency") as RecurrenceFrequency;
    const intervalUnit = text("intervalUnit") as RecurrenceUnit;
    const count = Number(text("interval"));
    const startDate = text("startDate");
    const endDate = text("endDate");
    const mode: RecurringMode = text("mode") === "automatic" ? "automatic" : "manual";
    const accountId = text("accountId");
    const notes = text("notes");
    const chosenCategory = text("category");

    if (!cleanName) return "Enter a name for this entry.";
    if (value === null) return "Enter an amount greater than zero.";
    if (!chosenCategory) return `Add a ${type} category first.`;
    if (!isValidIsoDate(startDate)) return "Choose a valid start date.";
    if (endDate && !isValidIsoDate(endDate)) return "Choose a valid end date.";
    if (endDate && endDate < startDate)
      return "The end date cannot be before the start date.";

    if (
      frequency === "custom" &&
      (!Number.isInteger(count) || count < 1 || count > MAX_INTERVAL)
    ) {
      return `Repeat every must be a whole number from 1 to ${MAX_INTERVAL}.`;
    }

    const custom = frequency === "custom";

    const shape = {
      frequency,
      interval: custom ? count : undefined,
      intervalUnit: custom ? intervalUnit : undefined,
      startDate,
      endDate: endDate || undefined
    };

    const existing = editingId ? entries.find(item => item.id === editingId) : undefined;

    // The entry was removed while the sheet was open: nothing to save.
    if (editingId && !existing) return null;

    let nextDueDate: string;
    let status: RecurringStatus = "active";

    if (existing) {
      const scheduleChanged =
        existing.frequency !== shape.frequency ||
        existing.interval !== shape.interval ||
        existing.intervalUnit !== shape.intervalUnit ||
        existing.startDate !== shape.startDate ||
        existing.endDate !== shape.endDate;

      if (scheduleChanged) {
        // Work out the next date again, from today and never before a created occurrence.
        const after = existing.lastGeneratedDate
          ? addDays(existing.lastGeneratedDate, 1)
          : shape.startDate;
        const from = after > todayText ? after : todayText;
        const next = nextOccurrenceOnOrAfter(shape, from);

        nextDueDate = next ?? "";
        status =
          next === null
            ? "completed"
            : existing.status === "completed"
              ? "active"
              : existing.status;
      } else {
        nextDueDate = existing.nextDueDate;
        status = existing.status;
      }
    } else {
      const first = firstDueDate(shape);

      if (first === null) return "The start date is after the end date.";

      nextDueDate = first;
    }

    const now = Date.now();

    const entry = normalizeRecurringEntry({
      id: existing?.id ?? crypto.randomUUID(),
      name: cleanName,
      type,
      amount: value,
      category: chosenCategory,
      accountId: accountId || undefined,
      notes: notes.trim() || undefined,
      ...shape,
      mode,
      status,
      nextDueDate,
      lastGeneratedDate: existing?.lastGeneratedDate,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now
    });

    if (!entry) return "This entry could not be saved. Please check the details.";

    onChange(
      existing
        ? entries.map(item => (item.id === existing.id ? entry : item))
        : [...entries, entry]
    );

    // Show the list the entry now belongs to, so it never seems to disappear.
    setStatusFilter(entry.status);
    setSearch("");

    return null;
  }

  const pauseEntry = useStableCallback((item: RecurringEntry) => {
    onChange(
      entries.map(entry =>
        entry.id === item.id
          ? { ...entry, status: "paused", updatedAt: Date.now() }
          : entry
      )
    );
  });

  const resumeEntry = useStableCallback((item: RecurringEntry) => {
    const schedule = resumeSchedule(item, today());

    onChange(
      entries.map(entry =>
        entry.id === item.id
          ? {
              ...entry,
              status: schedule.status,
              nextDueDate: schedule.nextDueDate,
              updatedAt: Date.now()
            }
          : entry
      )
    );
  });

  const deleteEntry = useStableCallback(async (item: RecurringEntry) => {
    const confirmed = await confirmAction(
      `Delete "${item.name}"? Transactions already created from it stay in your history.`,
      { title: "Delete recurring entry", confirmLabel: "Delete", danger: true }
    );

    if (confirmed) {
      onChange(entries.filter(entry => entry.id !== item.id));
    }
  });

  const editEntry = useStableCallback((item: RecurringEntry) =>
    setSheet({ kind: "edit", entry: item })
  );

  const emptyForFilter = entries.length > 0 && visible.length === 0;

  return (
    <section className={`rec rec7${entering ? " mx-stagger" : ""}`}>
      <h3 className={`rec-title${rise}`}>Recurring entries</h3>

      {entries.length > 0 && (
        <>
          <div className={`rec-stats mx-card${rise}`}>
            <div className="rec-stat rec-stat-income">
              <span>Expected income / month</span>
              <strong>
                <MoneyText text={money(expected.income)} />
              </strong>
            </div>
            <div className="rec-stat rec-stat-expense">
              <span>Expected expenses / month</span>
              <strong>
                <MoneyText text={money(expected.expense)} />
              </strong>
            </div>
          </div>
          <p className="form-hint rec-note">
            Planned averages of your active entries. Not counted in your real income or
            expenses.
          </p>
        </>
      )}

      <button
        type="button"
        className={`rec-add mx-btn mx-btn--block mx-btn--secondary${rise}`}
        aria-haspopup="dialog"
        onClick={() => setSheet({ kind: "add" })}
      >
        <Plus size={18} strokeWidth={1.5} aria-hidden="true" />
        Add recurring entry
      </button>

      {dueNow.length > 0 && (
        <div
          className={`rec-due mx-card${rise}`}
          role="region"
          aria-label="Waiting for your confirmation"
        >
          <h3>
            <Check size={18} strokeWidth={1.5} aria-hidden="true" /> Waiting for you ·{" "}
            {dueNow.length}
          </h3>
          <ul>
            {dueNow.map(item => (
              <li key={item.entry.id}>
                <div className="rec-due-text">
                  <strong>{item.entry.name}</strong>
                  <span>
                    Due {formatDate(item.dueDate)}
                    {item.moreDue > 0 ? ` · ${item.moreDue} more after this` : ""} ·{" "}
                    <span className={`rec-${item.entry.type}`}>
                      {item.entry.type === "income" ? "+" : "-"}
                      <MoneyText text={money(item.entry.amount)} />
                    </span>
                  </span>
                </div>
                <div className="rec-due-actions">
                  <button
                    type="button"
                    className="mx-btn mx-btn--primary mx-btn--sm"
                    aria-label={`Add ${item.entry.name} to transactions`}
                    onClick={() => onConfirm(item.entry.id, item.dueDate)}
                  >
                    Add
                  </button>
                  <button
                    type="button"
                    className="rec-skip mx-btn mx-btn--ghost mx-btn--sm"
                    aria-label={`Skip ${item.entry.name} this time`}
                    onClick={() => onSkip(item.entry.id, item.dueDate)}
                  >
                    Skip
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {upcoming.length > 0 && (
        <div className={`rec-upcoming mx-card${rise}`}>
          <h3>
            <CalendarDays size={18} strokeWidth={1.5} aria-hidden="true" /> Upcoming ·
            next {UPCOMING_DAYS} days
          </h3>
          <ul>
            {upcoming.map(item => (
              <li key={item.id}>
                <span className="rec-up-name">{item.name}</span>
                <span
                  className={
                    item.nextDueDate < todayText
                      ? "rec-overdue mx-badge mx-badge--bad"
                      : "rec-up-date"
                  }
                >
                  {item.nextDueDate < todayText ? "Overdue · " : ""}
                  {formatDate(item.nextDueDate)}
                </span>
                <span className={`rec-amount rec-${item.type}`}>
                  {item.type === "income" ? "+" : "-"}
                  <MoneyText text={money(item.amount)} className="mx-money--fit" />
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {showTools && (
        <>
          <div className="transaction-search">
            <Search size={18} strokeWidth={1.5} aria-hidden="true" />
            <input
              aria-label="Search recurring entries"
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Search name, category or notes"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearch("")}
              >
                <X size={18} strokeWidth={1.5} aria-hidden="true" />
              </button>
            )}
          </div>

          <FilterChips
            label="Recurring entry status"
            chips={[
              { id: "active", label: "Active", count: counts.active },
              { id: "paused", label: "Paused", count: counts.paused },
              { id: "completed", label: "Completed", count: counts.completed }
            ]}
            value={statusFilter}
            onChange={setStatusFilter}
          />
        </>
      )}

      {entries.length === 0 ? (
        <EmptyState
          compact
          icon={<Repeat />}
          title="No recurring entries yet"
          hint="Add rent, salary, subscriptions or any money that repeats."
          actionLabel="Add recurring entry"
          onAction={() => setSheet({ kind: "add" })}
        />
      ) : emptyForFilter ? (
        <EmptyState
          compact
          icon={<Search />}
          title={search ? "No entries match your search" : `No ${statusFilter} entries`}
          hint={
            search ? "Try another word or clear the search." : "Entries will appear here."
          }
        />
      ) : (
        <ul
          className={`rec-list${entering ? " mx-stagger" : ""}`}
          aria-label="Recurring entries"
        >
          {visible.map((item, index) => (
            <RecurringRow
              key={item.id}
              item={item}
              todayText={todayText}
              rise={entering && index < 6}
              onEdit={editEntry}
              onPause={pauseEntry}
              onResume={resumeEntry}
              onDelete={deleteEntry}
            />
          ))}
        </ul>
      )}

      {sheet && (
        <PendingSheet
          key={sheet.kind === "edit" ? `edit-${sheet.entry.id}` : "add"}
          title={sheet.kind === "edit" ? "Edit recurring entry" : "New recurring entry"}
          subtitle={sheet.kind === "edit" ? sheet.entry.name : undefined}
          submitLabel={sheet.kind === "edit" ? "Save changes" : "Save recurring entry"}
          onSubmit={saveEntry}
          onClosed={() => setSheet(null)}
        >
          <RecurringFields
            categories={categories}
            accounts={accounts}
            entry={sheet.kind === "edit" ? sheet.entry : undefined}
          />
        </PendingSheet>
      )}
    </section>
  );
}

interface RowProps {
  item: RecurringEntry;
  todayText: string;
  rise: boolean;
  onEdit: (item: RecurringEntry) => void;
  onPause: (item: RecurringEntry) => void;
  onResume: (item: RecurringEntry) => void;
  onDelete: (item: RecurringEntry) => Promise<void>;
}

/** One entry. Memoised: it only redraws when its own entry or today changes. */
const RecurringRow = memo(function RecurringRow({
  item,
  todayText,
  rise,
  onEdit,
  onPause,
  onResume,
  onDelete
}: RowProps) {
  const due = nextDueInfo(item.nextDueDate, todayText);

  return (
    <li
      className={`rec-item mx-card rec-item-${item.status}${rise ? " mx-rise-in" : ""}`}
    >
      <div className="rec-item-main">
        <div className="rec-item-text">
          <strong>{item.name}</strong>
          <span>{describeFrequency(item)}</span>
        </div>
        <span className={`rec-amount rec-${item.type}`}>
          {item.type === "income" ? "+" : "-"}
          <MoneyText text={money(item.amount)} className="mx-money--fit" />
        </span>
      </div>

      <div className="rec-badges">
        <span className={`mx-badge rec-status rec-status-${item.status}`}>
          {STATUS_LABEL[item.status]}
        </span>
        {item.status === "active" && (
          <span
            className={`rec-next mx-badge rec-next-${due.tone} ${NEXT_BADGE[due.tone]}`}
          >
            <CalendarDays size={14} strokeWidth={1.5} aria-hidden="true" /> {due.text}
          </span>
        )}
      </div>

      <p className="rec-meta">
        {item.category} · {item.mode === "automatic" ? "Automatic" : "Confirm first"}
        {item.endDate ? ` · Ends ${formatDate(item.endDate)}` : ""}
      </p>

      <div className="rec-actions">
        <button
          type="button"
          aria-label={`Edit ${item.name}`}
          onClick={() => onEdit(item)}
        >
          <Pencil size={18} strokeWidth={1.5} aria-hidden="true" /> Edit
        </button>
        {item.status === "active" && (
          <button
            type="button"
            aria-label={`Pause ${item.name}`}
            onClick={() => onPause(item)}
          >
            <Pause size={18} strokeWidth={1.5} aria-hidden="true" /> Pause
          </button>
        )}
        {item.status === "paused" && (
          <button
            type="button"
            aria-label={`Resume ${item.name}`}
            onClick={() => onResume(item)}
          >
            <Play size={18} strokeWidth={1.5} aria-hidden="true" /> Resume
          </button>
        )}
        <button
          type="button"
          className="rec-danger"
          aria-label={`Delete ${item.name}`}
          onClick={() => void onDelete(item)}
        >
          <Trash2 size={18} strokeWidth={1.5} aria-hidden="true" /> Delete
        </button>
      </div>
    </li>
  );
});

/** The sheet's fields. Read back with FormData, so each input keeps its name. */
function RecurringFields({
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
