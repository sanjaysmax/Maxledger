import { useEffect, type MutableRefObject } from "react";
import {
  onReminderTapped,
  syncPaymentReminders
} from "../../services/reminders/paymentReminders";
import type { AppData } from "../../types";

// Keeps phone reminders in step with the saved payments. A reminder is
// re-planned whenever payments change, and again when the app comes back to
// the front, so a new day's "overdue" list is never stale.
// Tapping a reminder calls onTap (the app opens the Pending tab).
export function useReminderSync(
  data: AppData,
  dataRef: MutableRefObject<AppData>,
  loaded: boolean,
  onTap: () => void
) {
  useEffect(() => {
    if (!loaded) return;

    void syncPaymentReminders(data.pendingPayments, data.recurringEntries ?? [], {
      cashDistributions: data.cashDistributions,
      budgets: data.budgets,
      categories: data.categories,
      transactions: data.transactions
    });

    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void syncPaymentReminders(
          dataRef.current.pendingPayments,
          dataRef.current.recurringEntries ?? [],
          {
            cashDistributions: dataRef.current.cashDistributions,
            budgets: dataRef.current.budgets,
            categories: dataRef.current.categories,
            transactions: dataRef.current.transactions
          }
        );
      }
    };

    document.addEventListener("visibilitychange", onVisible);

    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [
    data.pendingPayments,
    data.recurringEntries,
    data.cashDistributions,
    data.budgets,
    data.categories,
    data.transactions,
    loaded,
    dataRef
  ]);

  useEffect(() => onReminderTapped(onTap), [onTap]);
}
