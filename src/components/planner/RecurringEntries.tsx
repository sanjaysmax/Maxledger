import { useMemo, useState } from "react";
import { useToday } from "../../hooks/shared/useToday";
import { useStableCallback } from "../../hooks/shared/useStableCallback";
import { useLatest } from "../../hooks/shared/useLatest";
import { useRecurringEntrance } from "../../hooks/planner/useRecurringEntrance";
import { CalendarDays, Check, Plus, Repeat, Search, X } from "lucide-react";
import type {
  Category,
  RecurrenceFrequency,
  RecurrenceUnit,
  RecurringEntry,
  RecurringMode,
  RecurringStatus,
  TransactionType,
  UpiAccount
} from "../../types";
import { today, money, formatDate } from "../../services/money/format";
import { isValidIsoDate, parseMoney } from "../../services/money/validation";
import {
  addDays,
  firstDueDate,
  expectedPerMonth,
  nextOccurrenceOnOrAfter,
  resumeSchedule
} from "../../services/planner/recurrence";
import {
  MAX_INTERVAL,
  normalizeRecurringEntry
} from "../../services/planner/recurringModel";
import { dueForConfirmation } from "../../services/planner/recurringGenerate";
import { upcomingEntries } from "../../services/planner/recurringView";
import { confirmAction } from "../../services/ui/confirm";
import FilterChips from "../shared/FilterChips";
import EmptyState from "../shared/EmptyState";
import PendingSheet from "../shared/PendingSheet";
import MoneyText from "../shared/MoneyText";
import RecurringFields from "./RecurringFields";
import RecurringRow from "./RecurringRow";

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

const UPCOMING_DAYS = 30;

// Search and the status chips only help once the list is long enough to need them.
// Below this, every entry is shown, with its status on the row.
const RECURRING_TOOLS_MIN = 6;

const STATUS_ORDER: Record<RecurringStatus, number> = {
  active: 0,
  paused: 1,
  completed: 2
};

/** Which form is open: a new entry, or one being changed. */
type RecurringSheet = { kind: "add" } | { kind: "edit"; entry: RecurringEntry };

export default function RecurringEntries({
  entries,
  categories,
  accounts,
  onChange,
  onConfirm,
  onSkip
}: Props) {
  const [sheet, setSheet] = useState<RecurringSheet | null>(null);
  const latest = useLatest({ entries, onChange });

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
  const expected = useMemo(() => expectedPerMonth(entries), [entries]);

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
      latest.current.onChange(
        latest.current.entries.filter(entry => entry.id !== item.id)
      );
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
