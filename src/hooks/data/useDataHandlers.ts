import type { ChangeEvent, Dispatch, MutableRefObject, SetStateAction } from "react";
import { exportBackup } from "../../services/saving/backup";
import { confirmAction } from "../../services/ui/confirm";
import { nextRestoreEpoch } from "../../services/data/dataMerge";
import * as ledger from "../../services/data/ledgerChanges";
import { applyPendingEdit } from "../../services/pending/pendingEdit";
import { today } from "../../services/money/format";
import { receivePayment } from "../../services/pending/pendingActions";
import {
  confirmOccurrence,
  skipOccurrence
} from "../../services/planner/recurringGenerate";
import { describeBackup, readBackup } from "../../services/data/restore";
import { saveSafetyCopy } from "../../services/data/restoreSafety";
import { hasCloudAccount, saveCloudSafetyCopy } from "../../services/saving/storage";
import { dismissToast, showToast } from "../../services/ui/toast";
import { describeRemoval } from "../../services/data/undo";
import type {
  AppData,
  Budget,
  CashDistribution as DistributionRecord,
  DashboardPreferences,
  EventCategory,
  EventClient,
  PaymentReceipt,
  PendingPayment,
  RecurringEntry,
  TeamMember,
  Transaction,
  MyBill
} from "../../types";

type PendingEditChanges = Parameters<typeof applyPendingEdit>[2];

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

    const after = ledger.changeDistributions(before, items);

    const removal = describeRemoval(before, after);

    if (removal === "event" || removal === "payment") {
      applyUndoable(
        after,
        removal === "event" ? "Event deleted" : "Payment record deleted"
      );
      return;
    }

    setData(current => ledger.changeDistributions(current, items));
  }

  /**
   * The last step of every restore, from a file or from the cloud. The restored
   * copy replaces the ledger, so a pending undo no longer applies.
   */
  function restoreLedger(restored: AppData) {
    dismissToast();
    setData(ledger.withListDefaults(restored));
    onRestored();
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

        // The restore marker must beat the one already here, even if this
        // phone's clock is behind.
        restoreLedger({
          ...backup.data,
          restoreEpoch: nextRestoreEpoch([current.restoreEpoch, backup.data.restoreEpoch])
        });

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
    setData(current => ledger.changePendingPayments(current, payments));
  }

  function handlePendingEdit(paymentId: string, changes: PendingEditChanges) {
    setData(current => applyPendingEdit(current, paymentId, changes, Date.now()));
  }

  function handleCreateClient(name: string) {
    setData(current => ledger.addClient(current, name, Date.now(), crypto.randomUUID()));
  }

  function handleClientsChange(
    clients: EventClient[],
    distributions: DistributionRecord[],
    payments?: PendingPayment[]
  ) {
    setData(current => ledger.changeClients(current, clients, distributions, payments));
  }

  function handleEventCategoriesChange(
    categories: EventCategory[],
    distributions: DistributionRecord[]
  ) {
    setData(current => ledger.changeEventCategories(current, categories, distributions));
  }

  function handleTeamMembersChange(members: TeamMember[]) {
    setData(current => ledger.changeTeamMembers(current, members));
  }

  function handleEventExpense(expense: Transaction) {
    setData(current =>
      ledger.addEventExpense(current, expense, Date.now(), crypto.randomUUID())
    );
  }

  function handleWalletEntries(
    entries: Transaction[],
    distributions?: DistributionRecord[]
  ) {
    const now = Date.now();
    const apply = (data: AppData) =>
      ledger.addWalletEntries(data, entries, distributions, now, () =>
        crypto.randomUUID()
      );

    // A repayment that no longer fits is not saved, so say so.
    const saved = new Set(apply(dataRef.current).transactions.map(item => item.id));

    setData(apply);

    if (entries.some(entry => !saved.has(entry.id))) {
      showToast(
        "Money received was not saved: it is more than what is left, or the payment was removed.",
        { variant: "error", duration: 8000 }
      );
    }
  }

  function handleCategoriesChange(
    categories: AppData["categories"],
    transactions: Transaction[],
    budgets: Budget[],
    recurringEntries: RecurringEntry[],
    pendingPayments: PendingPayment[]
  ) {
    setData(current =>
      ledger.changeCategories(
        current,
        categories,
        transactions,
        budgets,
        recurringEntries,
        pendingPayments
      )
    );
  }

  function handleBudgetsChange(budgets: Budget[]) {
    setData(current => ledger.changeBudgets(current, budgets));
  }

  function handleRecurringChange(recurringEntries: RecurringEntry[]) {
    setData(current => ledger.changeRecurringEntries(current, recurringEntries));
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

  function handleSaveMyBill(bill: MyBill) {
    const now = Date.now();

    setData(current => ledger.saveMyBill(current, bill, now));
  }

  function handleDashboardPreferences(preferences: DashboardPreferences) {
    setData(current => ledger.changeDashboardPreferences(current, preferences));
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
    restoreLedger,
    handlePendingChange,
    handlePendingEdit,
    handleCreateClient,
    handleClientsChange,
    handleEventCategoriesChange,
    handleTeamMembersChange,
    handleEventExpense,
    handleWalletEntries,
    handleCategoriesChange,
    handleBudgetsChange,
    handleRecurringChange,
    handleRecurringConfirm,
    handleRecurringSkip,
    handleDashboardPreferences,
    handleSaveMyBill,
    handleReceive
  };
}
