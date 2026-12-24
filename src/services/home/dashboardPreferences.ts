import type { PendingPayment } from "../../types";
import { subMoney, sumMoney } from "../money/money";

export type WidgetId = "balance" | "recent" | "pending";
export type WidgetSize = "compact" | "expanded";

export interface Preferences {
  order: WidgetId[];
  visible: Record<WidgetId, boolean>;
  sizes: Record<WidgetId, WidgetSize>;
}

/** What is still to be received on a payment, never below zero. Exact in paise. */
export function pendingAmount(payment: PendingPayment): number {
  return Math.max(
    0,
    subMoney(
      payment.expectedAmount,
      sumMoney(payment.receipts.map(receipt => receipt.amount))
    )
  );
}

export const DEFAULT_PREFERENCES: Preferences = {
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

const WIDGET_IDS: WidgetId[] = ["balance", "recent", "pending"];

export function normalizePreferences(raw: unknown): Preferences {
  const parsed = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;

  const savedOrder = Array.isArray(parsed.order)
    ? parsed.order.filter((id): id is WidgetId => WIDGET_IDS.includes(id as WidgetId))
    : [];

  const visibleRaw = (parsed.visible || {}) as Record<string, unknown>;
  const sizesRaw = (parsed.sizes || {}) as Record<string, unknown>;

  const visible = { ...DEFAULT_PREFERENCES.visible };
  const sizes = { ...DEFAULT_PREFERENCES.sizes };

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
