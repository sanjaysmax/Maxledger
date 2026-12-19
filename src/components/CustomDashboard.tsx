import { memo, useEffect, useMemo, useState } from "react";
import { useBackClose } from "../hooks/useBackClose";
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
} from "../types";
import { isReducedMotion } from "../services/motionPref";
import { calculateTotals } from "../services/totals";
import { subMoney, sumMoney } from "../services/money";
import { BalanceWidget, PendingWidget, RecentWidget } from "./DashboardWidgets";

type WidgetId = "balance" | "recent" | "pending";
type WidgetSize = "compact" | "expanded";

/** What is still to be received on a payment, never below zero. Exact in paise. */
function pendingAmount(payment: PendingPayment): number {
  return Math.max(
    0,
    subMoney(
      payment.expectedAmount,
      sumMoney(payment.receipts.map(receipt => receipt.amount))
    )
  );
}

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

interface Preferences {
  order: WidgetId[];
  visible: Record<WidgetId, boolean>;
  sizes: Record<WidgetId, WidgetSize>;
}

const DEFAULTS: Preferences = {
  order: ["balance", "recent", "pending"],
  visible: {
    balance: true,
    // The Transactions list sits below the dashboard and shows the same
    // entries. The owner chose to keep this widget visible by default; it can
    // still be hidden under Customise.
    recent: true,
    pending: true
  },
  sizes: {
    balance: "compact",
    recent: "expanded",
    pending: "compact"
  }
};

// Settings now live in the main data (so they sync and are backed up).
// This key is only read once to carry over settings saved by older versions.
const STORAGE_KEY = "maxledger_dashboard_preferences_v1";

const WIDGET_IDS: WidgetId[] = ["balance", "recent", "pending"];

function normalizePreferences(raw: unknown): Preferences {
  const parsed = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;

  const savedOrder = Array.isArray(parsed.order)
    ? parsed.order.filter((id): id is WidgetId => WIDGET_IDS.includes(id as WidgetId))
    : [];

  const visibleRaw = (parsed.visible || {}) as Record<string, unknown>;
  const sizesRaw = (parsed.sizes || {}) as Record<string, unknown>;

  const visible = { ...DEFAULTS.visible };
  const sizes = { ...DEFAULTS.sizes };

  for (const id of WIDGET_IDS) {
    if (typeof visibleRaw[id] === "boolean") {
      visible[id] = visibleRaw[id] as boolean;
    }

    if (sizesRaw[id] === "compact" || sizesRaw[id] === "expanded") {
      sizes[id] = sizesRaw[id] as WidgetSize;
    }
  }

  return {
    // Remove duplicates and make sure no widget can ever go missing.
    order: Array.from(new Set([...savedOrder, ...WIDGET_IDS])),
    visible,
    sizes
  };
}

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
    const order = [...preferences.order];
    const from = order.indexOf(id);
    const to = from + step;

    if (from < 0 || to < 0 || to >= order.length) return;

    [order[from], order[to]] = [order[to], order[from]];
    update({ ...preferences, order });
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

  // This month, by local date.
  const now = new Date();
  const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const monthName = now.toLocaleDateString("en-IN", { month: "long" });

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
                aria-label={`${preferences.visible[id] ? "Hide" : "Show"} ${LABELS[id]}`}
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
