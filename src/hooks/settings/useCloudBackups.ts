import { useEffect, useState } from "react";
import {
  auth,
  createCloudBackup,
  getCloudBackupData,
  getCloudBackups,
  restoreCloudBackup
} from "../../services/cloud/supabase";
import { confirmAction } from "../../services/ui/confirm";
import { describeBackup, validateAppData } from "../../services/data/restore";
import { recordBackup } from "../../services/saving/backupReminder";
import type { AppData } from "../../types";

export type BackupItem = {
  id: string;
  createdAt: unknown;
  kind: "automatic" | "manual" | "pre_restore";
};

/** Cloud dates arrive as ISO text; older records may hold a number or a Date. */
export function toDateValue(value: unknown): Date | null {
  if (!value) return null;

  if (typeof value === "object" && "toDate" in value) {
    const convert = (value as { toDate?: unknown }).toDate;
    return typeof convert === "function" ? (convert.call(value) as Date) : null;
  }

  if (typeof value === "string" || typeof value === "number") {
    return new Date(value);
  }

  return value instanceof Date ? value : null;
}

function isAppData(value: unknown): value is AppData {
  if (!value || typeof value !== "object") return false;

  const record = value as Record<string, unknown>;

  return (
    Array.isArray(record.transactions) &&
    Array.isArray(record.pendingPayments) &&
    Array.isArray(record.categories) &&
    Array.isArray(record.accounts) &&
    Array.isArray(record.budgets)
  );
}

/** The cloud backups of the signed-in person: list, create and restore. */
export function useCloudBackups(
  currentData: AppData,
  onRestore: (data: AppData) => void
) {
  const [backups, setBackups] = useState<BackupItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [messageError, setMessageError] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  const userId = auth.currentUser?.uid;

  async function refreshBackups() {
    if (!userId) {
      setBackups([]);
      setLoading(false);
      return;
    }

    setLoading(true);

    try {
      const items = await getCloudBackups(userId);
      setBackups(items as BackupItem[]);
      setLoadFailed(false);

      // A manual backup made on another device (or before a reinstall) still
      // counts for the 30-day backup reminder.
      const newestManual = (items as BackupItem[]).find(item => item.kind === "manual");

      if (newestManual) {
        const date = toDateValue(newestManual.createdAt);

        if (date && !Number.isNaN(date.getTime())) {
          void recordBackup(date.getTime());
        }
      }
    } catch (error) {
      console.error(error);
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refreshBackups();
    // Reload only when the signed-in user changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  async function handleCreateBackup() {
    if (!userId) {
      setMessage("Please sign in first.");
      setMessageError(true);
      return;
    }

    setBusy(true);
    setMessage("");

    try {
      await createCloudBackup(userId, currentData);
      void recordBackup();
      setMessage("Your manual backup is safely stored in the cloud.");
      setMessageError(false);
      await refreshBackups();
    } catch (error) {
      console.error(error);
      setMessage("Backup failed. Please try again.");
      setMessageError(true);
    } finally {
      setBusy(false);
    }
  }

  async function handleRestore(backup: BackupItem) {
    if (!userId) {
      setMessage("Please sign in first.");
      setMessageError(true);
      return;
    }

    // Load this one backup, check it and show what is inside before replacing
    // anything. The list itself holds no ledger data.
    let preview: string;

    setBusy(true);
    setMessage("");

    try {
      const validated = validateAppData(await getCloudBackupData(userId, backup.id));
      const savedAt = toDateValue(backup.createdAt);

      preview = describeBackup(
        savedAt instanceof Date && !Number.isNaN(savedAt.getTime())
          ? { ...validated, exportedAt: savedAt.toISOString() }
          : validated,
        currentData
      );
    } catch (error) {
      console.error(error);
      setMessage(
        error instanceof Error
          ? `This backup can't be restored. ${error.message}`
          : "This backup can't be restored."
      );
      setMessageError(true);
      setBusy(false);
      return;
    }

    setBusy(false);

    const confirmed = await confirmAction(
      `${preview}\n\nYour current data is saved as a safety backup first.`,
      { title: "Restore this backup?", confirmLabel: "Restore", danger: true }
    );

    if (!confirmed) return;

    setBusy(true);
    setMessage("");

    try {
      const restored = await restoreCloudBackup(userId, backup.id, currentData);

      if (!isAppData(restored)) {
        throw new Error("Invalid backup format.");
      }

      onRestore(restored);
      setMessage("Backup restored successfully.");
      setMessageError(false);
      await refreshBackups();
    } catch (error) {
      console.error(error);
      setMessage(
        error instanceof Error && error.message
          ? `Restore failed. ${error.message}`
          : "Restore failed. Please try again."
      );
      setMessageError(true);
    } finally {
      setBusy(false);
    }
  }

  function reload() {
    setMessage("");
    void refreshBackups();
  }

  return {
    signedIn: Boolean(userId),
    backups,
    loading,
    busy,
    message,
    messageError,
    loadFailed,
    createBackup: handleCreateBackup,
    restore: handleRestore,
    reload
  };
}
