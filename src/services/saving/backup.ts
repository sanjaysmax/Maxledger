import type { AppData } from "../../types";
import { saveFileToDevice } from "../exports/files";
import { recordBackup } from "./backupReminder";
import { encodeLedger } from "../data/ledgerFormat";
import { localToday } from "../pending/pendingMath";
import { showToast } from "../ui/toast";

/** MaxLedger-Backup-YYYY-MM-DD.json, dated by the phone's clock, not UTC. */
export function backupFileName(): string {
  return `MaxLedger-Backup-${localToday()}.json`;
}

/** Returns true when the backup file was saved. */
export async function exportBackup(data: AppData): Promise<boolean> {
  try {
    const backup = {
      app: "MaxLedger",
      // Version 2 files hold amounts in whole paise under `ledger`. Older app
      // versions look for `data` and refuse the file instead of misreading it.
      version: 2,
      exportedAt: new Date().toISOString(),
      ledger: encodeLedger(data)
    };

    const filename = backupFileName();

    // Saves straight to Downloads with Open / Share buttons (same as CSV/Excel).
    await saveFileToDevice(
      filename,
      // No indentation: it adds nearly half to the size of a large ledger.
      { text: JSON.stringify(backup) },
      "application/json"
    );

    // Only reached when the file was really saved, so the 30-day reminder
    // restarts from here.
    await recordBackup();

    return true;
  } catch (error) {
    console.error("Backup export failed:", error);
    showToast("Unable to create backup. Please try again.");

    return false;
  }
}
