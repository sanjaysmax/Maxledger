import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import { showToast } from "../../services/ui/toast";
import { revertDelete } from "../../services/data/undo";
import {
  deletePendingPaymentEntry,
  deleteTransactionEntry
} from "../../services/pending/pendingActions";
import type { AppData } from "../../types";

type Options = {
  setData: Dispatch<SetStateAction<AppData>>;
  dataRef: MutableRefObject<AppData>;
  // Marks the list so rows slide when something is added, removed or restored.
  snapshotList: (removedId?: string) => void;
  // While an Undo toast shows, saves stay on this device (see useCloudSync).
  holdCloudRef: MutableRefObject<boolean>;
  undoEntryRef: MutableRefObject<object | null>;
  // Uploads to the cloud now, once the delete is final.
  retrySync: () => void;
};

// Deletes that can be undone for 5 seconds. Only the latest delete can be
// undone: showing a new toast makes the earlier delete final.
export function useUndoDelete({
  setData,
  dataRef,
  snapshotList,
  holdCloudRef,
  undoEntryRef,
  retrySync
}: Options) {
  function finishUndo(entry: object) {
    if (undoEntryRef.current !== entry) return;

    undoEntryRef.current = null;
    holdCloudRef.current = false;
    retrySync();
  }

  function undoDelete(entry: object, before: AppData, after: AppData) {
    if (undoEntryRef.current !== entry) return;

    undoEntryRef.current = null;
    holdCloudRef.current = false;

    snapshotList();
    setData(current => revertDelete(before, after, current));
    showToast("Restored", 1800);
  }

  /** Shows "<label> · Undo" for 5 seconds. */
  function offerUndo(label: string, before: AppData, after: AppData) {
    const entry = {};

    // Showing this toast closes the previous one, which makes that earlier
    // delete final (only the latest delete can be undone).
    showToast(label, {
      duration: 5000,
      hold: true,
      actions: [{ label: "Undo", onClick: () => undoDelete(entry, before, after) }],
      // Runs after the Undo button's own handler, so an undo is never
      // mistaken for a timeout.
      onClose: () => {
        window.setTimeout(() => finishUndo(entry), 0);
      }
    });

    undoEntryRef.current = entry;
    holdCloudRef.current = true;
  }

  function applyUndoable(next: AppData, label: string) {
    const before = dataRef.current;

    dataRef.current = next;
    setData(next);
    offerUndo(label, before, next);
  }

  function deleteTransaction(id: string) {
    const result = deleteTransactionEntry(dataRef.current, id, Date.now());

    if (!result) return;

    snapshotList(id);
    applyUndoable(result.data, result.label);
  }

  /**
   * Permanently deletes a pending payment together with the income entries
   * its received payments created. Undo brings all of it back.
   */
  function deletePendingPayment(id: string) {
    const next = deletePendingPaymentEntry(dataRef.current, id);

    if (!next) return;

    applyUndoable(next, "Payment deleted");
  }

  return { applyUndoable, deleteTransaction, deletePendingPayment };
}
