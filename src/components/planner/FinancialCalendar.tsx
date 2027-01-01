import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import EmptyState from "../shared/EmptyState";
import { Dot, EntryRow } from "./CalendarEntryRow";
import {
  buildCalendarEntries,
  categoriesOf,
  dayColours,
  filterEntries,
  filtersActive,
  groupByDate,
  monthGrid,
  NO_FILTERS,
  overdueEntries,
  shiftMonth,
  upcomingEntries,
  weekDates,
  type CalendarColour,
  type CalendarEntry,
  type CalendarFilters,
  type CalendarInput
} from "../../services/planner/financialCalendar";
import { formatDate } from "../../services/money/format";
import { useToday } from "../../hooks/shared/useToday";
import {
  getRecurringReminderPrefs,
  isPaymentRemindersEnabled,
  paymentRemindersAvailable,
  type RecurringReminderPrefs
} from "../../services/reminders/paymentReminders";
import { addDays } from "../../services/planner/recurrence";
import type { PaymentReceipt } from "../../types";

type View = "month" | "week" | "day" | "upcoming";

const VIEWS: { id: View; label: string }[] = [
  { id: "month", label: "Month" },
  { id: "week", label: "Week" },
  { id: "day", label: "Day" },
  { id: "upcoming", label: "Upcoming" }
];

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

const LEGEND: { colour: CalendarColour; label: string }[] = [
  { colour: "green", label: "Received income" },
  { colour: "red", label: "Expenses" },
  { colour: "amber", label: "Pending payments" },
  { colour: "blue", label: "Expected receipts" },
  { colour: "purple", label: "Events and team payments" },
  { colour: "grey", label: "Budget deadlines" }
];

const UPCOMING_DAYS = 30;

const longDate = (date: string): string =>
  new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long"
  });

const monthTitle = (month: string): string =>
  new Date(`${month}-01T00:00:00`).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric"
  });

export interface CalendarProps extends CalendarInput {
  /** Same handler the Pending screen uses. Called only after the person confirms. */
  onReceive: (paymentId: string, receipt: PaymentReceipt, category?: string) => void;
  onOpenTransaction: (transactionId: string) => void;
  onOpenSettings: () => void;
}

export default function FinancialCalendar(props: CalendarProps) {
  const today = useToday();
  const [view, setView] = useState<View>("month");
  const [month, setMonth] = useState(today.slice(0, 7));
  const [selected, setSelected] = useState(today);
  // At midnight, a calendar that was on "today" moves on to the new day.
  const [seenDay, setSeenDay] = useState(today);

  if (seenDay !== today) {
    setSeenDay(today);

    if (selected === seenDay) {
      setSelected(today);
      setMonth(today.slice(0, 7));
    }
  }
  const [filters, setFilters] = useState<CalendarFilters>(NO_FILTERS);
  const [openId, setOpenId] = useState("");
  const [paymentReminders, setPaymentReminders] = useState<boolean | null>(null);
  const [recurringReminders, setRecurringReminders] =
    useState<RecurringReminderPrefs | null>(null);

  const input: CalendarInput = useMemo(
    () => ({
      transactions: props.transactions,
      pendingPayments: props.pendingPayments,
      recurringEntries: props.recurringEntries,
      cashDistributions: props.cashDistributions,
      budgets: props.budgets,
      categories: props.categories,
      deletedTransactionIds: props.deletedTransactionIds
    }),
    [
      props.transactions,
      props.pendingPayments,
      props.recurringEntries,
      props.cashDistributions,
      props.budgets,
      props.categories,
      props.deletedTransactionIds
    ]
  );

  useEffect(() => {
    let alive = true;

    if (paymentRemindersAvailable()) {
      void isPaymentRemindersEnabled().then(value => alive && setPaymentReminders(value));
      void getRecurringReminderPrefs().then(
        value => alive && setRecurringReminders(value)
      );
    }

    return () => {
      alive = false;
    };
  }, []);

  const grid = useMemo(() => monthGrid(month), [month]);
  const week = useMemo(() => weekDates(selected), [selected]);

  const range = useMemo(() => {
    if (view === "month") return { from: grid[0], to: grid[grid.length - 1] };
    if (view === "week") return { from: week[0], to: week[6] };
    if (view === "day") return { from: selected, to: selected };

    return { from: today, to: addDays(today, UPCOMING_DAYS - 1) };
  }, [view, grid, week, selected, today]);

  const entries = useMemo(
    () => buildCalendarEntries(input, { ...range, today }),
    [input, range, today]
  );

  const categories = useMemo(() => categoriesOf(entries), [entries]);
  const shown = useMemo(() => filterEntries(entries, filters), [entries, filters]);
  const byDate = useMemo(() => groupByDate(shown), [shown]);

  const overdue = useMemo(() => overdueEntries(input, today), [input, today]);
  const overdueShown = useMemo(() => filterEntries(overdue, filters), [overdue, filters]);

  const upcoming = useMemo(
    () =>
      view === "upcoming"
        ? filterEntries(upcomingEntries(input, today, UPCOMING_DAYS), filters)
        : [],
    [view, input, today, filters]
  );

  const empty =
    props.transactions.length === 0 &&
    props.pendingPayments.length === 0 &&
    (props.recurringEntries ?? []).length === 0 &&
    (props.cashDistributions ?? []).length === 0 &&
    props.budgets.length === 0;

  function pickDate(date: string) {
    setSelected(date);
    setOpenId("");
    if (date.slice(0, 7) !== month) setMonth(date.slice(0, 7));
  }

  function rows(list: CalendarEntry[], showDate: boolean) {
    return (
      <ul className="pc-entries">
        {list.map(entry => (
          <EntryRow
            key={entry.id}
            {...props}
            entry={entry}
            today={today}
            showDate={showDate}
            open={openId === entry.id}
            onToggle={() => setOpenId(current => (current === entry.id ? "" : entry.id))}
          />
        ))}
      </ul>
    );
  }

  const dayList = byDate.get(selected) ?? [];

  return (
    <section className="pc" aria-label="Financial calendar">
      <div className="pl-chips" role="group" aria-label="Calendar view">
        {VIEWS.map(item => (
          <button
            key={item.id}
            type="button"
            className="mx-chip"
            aria-pressed={view === item.id}
            onClick={() => {
              setView(item.id);
              setOpenId("");
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      {overdue.length > 0 && (
        <button type="button" className="pc-overdue" onClick={() => setView("upcoming")}>
          <AlertTriangle size={18} aria-hidden="true" />
          {overdue.length} overdue. Review them
        </button>
      )}

      <div className="pc-filters">
        <div className="pl-chips" role="group" aria-label="Show income or expenses">
          {(["all", "income", "expense"] as const).map(flow => (
            <button
              key={flow}
              type="button"
              className="mx-chip"
              aria-pressed={filters.flow === flow}
              onClick={() => setFilters(current => ({ ...current, flow }))}
            >
              {flow === "all" ? "All" : flow === "income" ? "Income" : "Expenses"}
            </button>
          ))}
        </div>

        <label className="pc-select">
          Category
          <select
            value={filters.category}
            onChange={event =>
              setFilters(current => ({ ...current, category: event.target.value }))
            }
          >
            <option value="">All categories</option>
            {categories.map(name => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>

        <div className="pc-toggles">
          <label className="pl-check">
            <input
              type="checkbox"
              checked={filters.eventsOnly}
              onChange={event =>
                setFilters(current => ({ ...current, eventsOnly: event.target.checked }))
              }
            />
            Events only
          </label>

          <label className="pl-check">
            <input
              type="checkbox"
              checked={filters.overdueOnly}
              onChange={event =>
                setFilters(current => ({ ...current, overdueOnly: event.target.checked }))
              }
            />
            Overdue only
          </label>

          {filtersActive(filters) && (
            <button
              type="button"
              className="pc-action"
              onClick={() => setFilters(NO_FILTERS)}
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {empty && (
        <EmptyState
          icon={<CalendarDays size={28} />}
          title="Nothing on the calendar yet"
          hint="Transactions, pending payments with a date, recurring entries, budgets and events appear here once you add them."
        />
      )}

      {!empty && view === "month" && (
        <div className="pl-card">
          <div className="pc-nav">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => setMonth(shiftMonth(month, -1))}
            >
              <ChevronLeft size={20} />
            </button>
            <h3>{monthTitle(month)}</h3>
            <button
              type="button"
              aria-label="Next month"
              onClick={() => setMonth(shiftMonth(month, 1))}
            >
              <ChevronRight size={20} />
            </button>
          </div>

          <div className="pc-grid" role="group" aria-label={monthTitle(month)}>
            {WEEKDAYS.map((name, index) => (
              <span key={index} className="pc-weekday" aria-hidden="true">
                {name}
              </span>
            ))}

            {grid.map(date => {
              const list = byDate.get(date) ?? [];

              return (
                <button
                  key={date}
                  type="button"
                  className={[
                    "pc-cell",
                    date.slice(0, 7) !== month ? "pc-out-month" : "",
                    date === today ? "pc-today" : "",
                    date === selected ? "pc-selected" : ""
                  ].join(" ")}
                  aria-label={`${longDate(date)}, ${list.length} ${list.length === 1 ? "entry" : "entries"}`}
                  aria-pressed={date === selected}
                  aria-current={date === today ? "date" : undefined}
                  onClick={() => pickDate(date)}
                >
                  <span>{Number(date.slice(8))}</span>
                  <span className="pc-dots">
                    {dayColours(list)
                      .slice(0, 4)
                      .map(colour => (
                        <Dot key={colour} colour={colour} />
                      ))}
                  </span>
                </button>
              );
            })}
          </div>

          <ul className="pc-legend" aria-label="Legend">
            {LEGEND.map(item => (
              <li key={item.colour}>
                <Dot colour={item.colour} /> {item.label}
              </li>
            ))}
          </ul>
        </div>
      )}

      {!empty && view !== "upcoming" && view !== "week" && (
        <div className="pl-card">
          <div className="pc-nav">
            <button
              type="button"
              aria-label="Previous day"
              onClick={() => pickDate(addDays(selected, -1))}
            >
              <ChevronLeft size={20} />
            </button>
            <h3>{longDate(selected)}</h3>
            <button
              type="button"
              aria-label="Next day"
              onClick={() => pickDate(addDays(selected, 1))}
            >
              <ChevronRight size={20} />
            </button>
          </div>

          {dayList.length === 0 ? (
            <p className="pl-muted">
              {filtersActive(filters)
                ? "Nothing matches the filters on this day."
                : "Nothing on this day."}
            </p>
          ) : (
            rows(dayList, false)
          )}
        </div>
      )}

      {!empty && view === "week" && (
        <div className="pl-card">
          <div className="pc-nav">
            <button
              type="button"
              aria-label="Previous week"
              onClick={() => pickDate(addDays(selected, -7))}
            >
              <ChevronLeft size={20} />
            </button>
            <h3>
              {formatDate(week[0])} to {formatDate(week[6])}
            </h3>
            <button
              type="button"
              aria-label="Next week"
              onClick={() => pickDate(addDays(selected, 7))}
            >
              <ChevronRight size={20} />
            </button>
          </div>

          {week.map(date => {
            const list = byDate.get(date) ?? [];

            return (
              <section key={date} className="pc-week-day">
                <h4 className={date === today ? "pc-today-label" : ""}>
                  {longDate(date)}
                </h4>
                {list.length === 0 ? (
                  <p className="pl-muted">Nothing</p>
                ) : (
                  rows(list, false)
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Still owed, so it stays in sight on today as well as under Upcoming. */}
      {!empty &&
        overdueShown.length > 0 &&
        (view === "upcoming" || (view !== "week" && selected === today)) && (
          <div className="pl-card">
            <h3>Overdue</h3>
            {rows(overdueShown, true)}
          </div>
        )}

      {!empty && view === "upcoming" && (
        <>
          <div className="pl-card">
            <h3>Next {UPCOMING_DAYS} days</h3>
            {upcoming.length === 0 ? (
              <p className="pl-muted">
                Nothing scheduled in the next {UPCOMING_DAYS} days.
              </p>
            ) : (
              rows(upcoming, true)
            )}
          </div>
        </>
      )}

      <div className="pl-card">
        <h3>Reminders</h3>

        {!paymentRemindersAvailable() ? (
          <p className="pl-muted">Reminders work in the Android app.</p>
        ) : (
          <ul className="pl-list">
            <li>
              <div>
                <strong>Pending payments</strong>
                <small>Due today and overdue</small>
              </div>
              <span>
                {paymentReminders === null ? "..." : paymentReminders ? "On" : "Off"}
              </span>
            </li>

            <li>
              <div>
                <strong>Recurring entries</strong>
                <small>
                  {recurringReminders?.enabled
                    ? `${recurringReminders.daysBefore === 0 ? "On the day" : `${recurringReminders.daysBefore} day${recurringReminders.daysBefore === 1 ? "" : "s"} before`}`
                    : "Bills and repeating income"}
                </small>
              </div>
              <span>
                {recurringReminders === null
                  ? "..."
                  : recurringReminders.enabled
                    ? "On"
                    : "Off"}
              </span>
            </li>
          </ul>
        )}

        <p className="pl-muted">
          Team payments have no due date, so they have no reminder. A reminder only
          notifies you. Nothing is recorded until you confirm it.
        </p>

        <button type="button" className="pc-action" onClick={props.onOpenSettings}>
          Open reminder settings
        </button>
      </div>
    </section>
  );
}
