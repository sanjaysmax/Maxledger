import { memo, useEffect, useMemo, useState } from "react";
import { useBackClose } from "../../hooks/shared/useBackClose";
import {
  Settings2,
  Eye,
  EyeOff,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  GripVertical
} from "lucide-react";
import type {
  Category,
  Transaction,
  PendingPayment,
  DashboardPreferences
} from "../../types";
import { isReducedMotion } from "../../services/ui/motionPref";
import { calculateTotals } from "../../services/money/totals";
import { sumMoney } from "../../services/money/money";
import { moveInOrder } from "../../services/home/dashboardOrder";
import {
  DEFAULT_PREFERENCES as DEFAULTS,
  normalizePreferences,
  pendingAmount,
  type Preferences,
  type WidgetId
} from "../../services/home/dashboardPreferences";
import { useToday } from "../../hooks/shared/useToday";
import { BalanceWidget, PendingWidget, RecentWidget } from "./DashboardWidgets";

interface Props {
  balance: number;
  income: number;
  expenses: number;
  transactions: Transaction[];
  pendingPayments: PendingPayment[];
  /** Used to show each category's emoji. Optional. */
  categories?: Category[];
  money: (amount: number) => string;
  preferences?: DashboardPreferences;
  onPreferencesChange: (next: DashboardPreferences) => void;
  onAddIncome?: () => void;
  onAddExpense?: () => void;
}

// Settings now live in the main data (so they sync and are backed up).
// This key is only read once to carry over settings saved by older versions.
const STORAGE_KEY = "maxledger_dashboard_preferences_v1";

const LABELS: Record<WidgetId, string> = {
  balance: "Balance overview",
  recent: "Recent transactions",
  pending: "Pending payments"
};

const HINTS: Partial<Record<WidgetId, string>> = {
  recent: "Same entries as the Transactions list below"
};

// The entrance plays once per app session, so switching
// tabs and coming back never replays them (it is the most visited screen).
let entrancePlayed = false;

function prefersReducedMotion(): boolean {
  return isReducedMotion();
}

function CustomDashboard({
  balance,
  transactions,
  pendingPayments,
  categories = [],
  money,
  preferences: savedPreferences,
  onPreferencesChange,
  onAddIncome,
  onAddExpense
}: Props) {
  const preferences = useMemo(
    () => normalizePreferences(savedPreferences),
    [savedPreferences]
  );

  const [editing, setEditing] = useState(false);
  const [dragged, setDragged] = useState<WidgetId | null>(null);
  const [entering, setEntering] = useState(
    () => !entrancePlayed && !prefersReducedMotion()
  );

  // Remove the entrance classes once they have played, so a widget that is
  // moved in the DOM while reordering does not animate again.
  useEffect(() => {
    if (!entering) return;

    entrancePlayed = true;
    const timer = window.setTimeout(() => setEntering(false), 700);
    return () => window.clearTimeout(timer);
  }, [entering]);

  // The phone's Back button leaves customise mode.
  useBackClose(editing, () => setEditing(false));

  // One-time carry-over of settings saved by older versions on this device.
  useEffect(() => {
    if (savedPreferences) return;

    try {
      const legacy = localStorage.getItem(STORAGE_KEY);

      if (legacy) {
        onPreferencesChange({
          ...normalizePreferences(JSON.parse(legacy)),
          updatedAt: Date.now()
        });
      }
    } catch {
      // Unreadable old settings are ignored; defaults are used.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function update(next: Preferences) {
    onPreferencesChange({ ...next, updatedAt: Date.now() });
  }

  function toggleVisibility(id: WidgetId) {
    update({
      ...preferences,
      visible: {
        ...preferences.visible,
        [id]: !preferences.visible[id]
      }
    });
  }

  function toggleSize(id: WidgetId) {
    update({
      ...preferences,
      sizes: {
        ...preferences.sizes,
        [id]: preferences.sizes[id] === "compact" ? "expanded" : "compact"
      }
    });
  }

  function moveWidget(target: WidgetId) {
    if (!dragged || dragged === target) return;

    const order = [...preferences.order];
    const from = order.indexOf(dragged);
    const to = order.indexOf(target);

    if (from < 0 || to < 0) return;

    order.splice(from, 1);
    order.splice(to, 0, dragged);

    update({ ...preferences, order });
    setDragged(null);
  }

  // Up / down buttons: reordering that works by touch, keyboard and screen reader.
  function moveBy(id: WidgetId, step: -1 | 1) {
    const order = moveInOrder(preferences.order, id, step);

    if (order === preferences.order) return;

    update({ ...preferences, order: [...order] });
  }

  function reset() {
    update({
      order: [...DEFAULTS.order],
      visible: { ...DEFAULTS.visible },
      sizes: { ...DEFAULTS.sizes }
    });
  }

  // Worked out again only when the data they come from changes, not on every
  // keystroke in the Home search box.
  const { activePayments, outstanding } = useMemo(() => {
    const active = pendingPayments.filter(payment => {
      if (payment.status === "cancelled") return false;

      return pendingAmount(payment) > 0;
    });

    return { activePayments: active, outstanding: sumMoney(active.map(pendingAmount)) };
  }, [pendingPayments]);

  // This month, by local date. useToday changes at midnight, so the card rolls
  // over to the new month even if the app stays open.
  const today = useToday();
  const monthKey = today.slice(0, 7);
  const monthName = new Date(`${today}T00:00:00`).toLocaleDateString("en-IN", {
    month: "long"
  });

  // The hero card shows this month only. The all-time balance stays as a
  // small chip under it.
  const {
    income: monthIncome,
    expenses: monthExpenses,
    savings: monthNet
  } = useMemo(
    () => calculateTotals(transactions.filter(item => item.date.startsWith(monthKey))),
    [transactions, monthKey]
  );
  const spentShare =
    monthIncome > 0
      ? Math.min(100, Math.round((monthExpenses / monthIncome) * 100))
      : monthExpenses > 0
        ? 100
        : 0;

  const recent = useMemo(
    () => [...transactions].sort((a, b) => b.createdAt - a.createdAt).slice(0, 5),
    [transactions]
  );

  function renderWidget(id: WidgetId) {
    if (!preferences.visible[id]) return null;

    const size = preferences.sizes[id];

    return (
      <section
        key={id}
        aria-label={LABELS[id]}
        className={`premium-dashboard-widget premium-widget-${id} ${size}${entering ? " mx-rise-in" : ""}`}
        draggable={editing}
        onDragStart={() => setDragged(id)}
        onDragOver={event => event.preventDefault()}
        onDrop={() => moveWidget(id)}
        onDragEnd={() => setDragged(null)}
      >
        {editing && (
          <div className="premium-widget-edit-bar">
            <GripVertical size={18} strokeWidth={1.5} />
            <span>Drag to reorder</span>
          </div>
        )}

        {id === "balance" && (
          <BalanceWidget
            balance={balance}
            monthName={monthName}
            monthIncome={monthIncome}
            monthExpenses={monthExpenses}
            monthNet={monthNet}
            spentShare={spentShare}
            size={size}
            entering={entering}
            editing={editing}
            money={money}
            onAddIncome={onAddIncome}
            onAddExpense={onAddExpense}
          />
        )}

        {id === "recent" && (
          <RecentWidget
            recent={recent}
            size={size}
            categories={categories}
            money={money}
          />
        )}

        {id === "pending" && (
          <PendingWidget
            activePayments={activePayments}
            outstanding={outstanding}
            size={size}
            money={money}
          />
        )}
      </section>
    );
  }

  return (
    <div className="custom-dashboard premium-dashboard">
      <div className="premium-dashboard-heading">
        <h2>Dashboard</h2>

        <button
          type="button"
          className={`premium-customise-button ${editing ? "active" : ""}`}
          onClick={() => setEditing(value => !value)}
        >
          <Settings2 size={18} strokeWidth={1.5} />
          {editing ? "Done" : "Customise"}
        </button>
      </div>

      {editing && (
        <div className="premium-dashboard-editor">
          <div className="premium-editor-heading">
            <div>
              <h3>Personalise dashboard</h3>
              <p>Manage widget visibility and size.</p>
            </div>

            <button type="button" onClick={reset}>
              <RotateCcw size={18} strokeWidth={1.5} />
              Reset
            </button>
          </div>

          {preferences.order.map((id, index) => (
            <div className="premium-editor-row" key={id}>
              <span>
                {LABELS[id]}
                {HINTS[id] && <small className="premium-editor-hint">{HINTS[id]}</small>}
              </span>

              <button
                type="button"
                onClick={() => moveBy(id, -1)}
                disabled={index === 0}
                aria-label={`Move ${LABELS[id]} up`}
              >
                <ChevronUp size={18} strokeWidth={1.5} />
              </button>

              <button
                type="button"
                onClick={() => moveBy(id, 1)}
                disabled={index === preferences.order.length - 1}
                aria-label={`Move ${LABELS[id]} down`}
              >
                <ChevronDown size={18} strokeWidth={1.5} />
              </button>

              <button
                type="button"
                onClick={() => toggleVisibility(id)}
                aria-label={`Show ${LABELS[id]}`}
                aria-pressed={preferences.visible[id]}
              >
                {preferences.visible[id] ? (
                  <Eye size={18} strokeWidth={1.5} />
                ) : (
                  <EyeOff size={18} strokeWidth={1.5} />
                )}
              </button>

              <button
                type="button"
                className="premium-editor-size"
                onClick={() => toggleSize(id)}
                aria-label={`${LABELS[id]} size: ${preferences.sizes[id]}. Change to ${preferences.sizes[id] === "compact" ? "expanded" : "compact"}`}
              >
                {preferences.sizes[id] === "compact" ? "Compact" : "Expanded"}
              </button>
            </div>
          ))}
        </div>
      )}

      <div className={`premium-dashboard-grid${entering ? " mx-stagger" : ""}`}>
        {preferences.order.map(renderWidget)}
      </div>
    </div>
  );
}

// Home re-renders on every keystroke in the search box. The dashboard does not
// depend on the search, so it only draws again when its own props change.
export default memo(CustomDashboard);
