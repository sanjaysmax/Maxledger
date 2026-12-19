import type { ChangeEvent, Dispatch, MutableRefObject, SetStateAction } from "react";
import type { Budget } from "../components/BudgetManager";
import { exportBackup } from "../services/backup";
import { confirmAction } from "../services/confirm";
import { nextRestoreEpoch, withDeletedPayments } from "../services/dataMerge";
import { withDeleted } from "../services/deletedIds";
import { today } from "../services/format";
import { receivePayment } from "../services/pendingActions";
import { confirmOccurrence, skipOccurrence } from "../services/recurringGenerate";
import { describeBackup, readBackup } from "../services/restore";
import { saveSafetyCopy } from "../services/restoreSafety";
import { hasCloudAccount, saveCloudSafetyCopy } from "../services/storage";
import { dismissToast, showToast } from "../services/toast";
import { describeRemoval } from "../services/undo";
import type {
  AppData,
  CashDistribution as DistributionRecord,
  DashboardPreferences,
  PaymentReceipt,
  PendingPayment,
  RecurringEntry,
  Transaction
} from "../types";

type Options = {
  setData: Dispatch<SetStateAction<AppData>>;
  dataRef: MutableRefObject<AppData>;
  applyUndoable: (next: AppData, label: string) => void;
  // Called after a backup is restored, so the app can go back to a clean Home.
  onRestored: () => void;
};

// The functions the screens call to change the ledger: events, restore,
// pending payments, categories, budgets, recurring entries, dashboard.
export function useDataHandlers({
  setData,
  dataRef,
  applyUndoable,
  onRestored
}: Options) {
  function handleDistributionsChange(items: DistributionRecord[]) {
    const before = dataRef.current;

    const after: AppData = {
      ...before,
      cashDistributions: items,
      deletedTransactionIds: withDeletedPayments(
        withDeleted(before, before.cashDistributions, items),
        before.cashDistributions,
        items
      )
    };

    const removal = describeRemoval(before, after);

    if (removal === "event" || removal === "payment") {
      applyUndoable(
        after,
        removal === "event" ? "Event deleted" : "Payment record deleted"
      );
      return;
    }

    setData(current => ({
      ...current,
      cashDistributions: items,
      deletedTransactionIds: withDeletedPayments(
        withDeleted(current, current.cashDistributions, items),
        current.cashDistributions,
        items
      )
    }));
  }

  async function handleRestore(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      // Every record is checked here; a damaged file stops with a clear message.
      const backup = await readBackup(file);

      const confirmed = await confirmAction(describeBackup(backup, dataRef.current), {
        title: "Restore this backup?",
        confirmLabel: "Restore",
        danger: true
      });

      if (confirmed) {
        // Keep a copy of what is here now, so a wrong file can be undone.
        const current = dataRef.current;

        const copy = await saveSafetyCopy(current, {
          hasCloudAccount,
          saveToCloud: saveCloudSafetyCopy,
          saveToFile: exportBackup
        });

        if (copy === "failed") {
          const goOn = await confirmAction(
            "A safety copy of your current data could not be saved. If you restore now, your current data cannot be brought back.",
            {
              title: "Restore without a safety copy?",
              confirmLabel: "Restore anyway",
              danger: true
            }
          );

          if (!goOn) return;
        }

        // A restore replaces everything, so a pending undo no longer applies.
        dismissToast();

        // The restore marker must beat the one already here, even if this
        // phone's clock is behind.
        setData({
          ...backup.data,
          restoreEpoch: nextRestoreEpoch([current.restoreEpoch, backup.data.restoreEpoch])
        });

        onRestored();

        showToast(
          backup.skipped > 0
            ? `Backup restored. ${backup.skipped} damaged record${
                backup.skipped === 1 ? " was" : "s were"
              } skipped.`
            : "Backup restored successfully."
        );
      }
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Unable to restore this backup."
      );
    } finally {
      event.target.value = "";
    }
  }

  function handlePendingChange(payments: PendingPayment[]) {
    setData(current => ({
      ...current,
      pendingPayments: payments
    }));
  }

  function handleCategoriesChange(
    categories: AppData["categories"],
    transactions: Transaction[],
    budgets: Budget[],
    recurringEntries: RecurringEntry[],
    pendingPayments: PendingPayment[]
  ) {
    setData(current => ({
      ...current,
      categories,
      transactions,
      budgets,
      recurringEntries,
      pendingPayments,
      deletedTransactionIds: withDeleted(current, current.categories, categories)
    }));
  }

  function handleBudgetsChange(budgets: Budget[]) {
    setData(current => ({
      ...current,
      budgets,
      deletedTransactionIds: withDeleted(current, current.budgets, budgets)
    }));
  }

  function handleRecurringChange(recurringEntries: RecurringEntry[]) {
    setData(current => ({
      ...current,
      recurringEntries,
      deletedTransactionIds: withDeleted(
        current,
        current.recurringEntries,
        recurringEntries
      )
    }));
  }

  function handleRecurringConfirm(entryId: string, dueDate: string) {
    const now = Date.now();

    setData(current => confirmOccurrence(current, entryId, dueDate, now));
    showToast("Transaction added", 1800);
  }

  function handleRecurringSkip(entryId: string, dueDate: string) {
    const now = Date.now();

    setData(current => skipOccurrence(current, entryId, dueDate, now));
  }

  function handleDashboardPreferences(preferences: DashboardPreferences) {
    setData(current => ({ ...current, dashboardPreferences: preferences }));
  }

  function handleReceive(paymentId: string, receipt: PaymentReceipt, category?: string) {
    setData(current =>
      receivePayment(current, paymentId, receipt, category, {
        now: Date.now(),
        today: today(),
        newId: () => crypto.randomUUID()
      })
    );
  }

  return {
    handleDistributionsChange,
    handleRestore,
    handlePendingChange,
    handleCategoriesChange,
    handleBudgetsChange,
    handleRecurringChange,
    handleRecurringConfirm,
    handleRecurringSkip,
    handleDashboardPreferences,
    handleReceive
  };
}
