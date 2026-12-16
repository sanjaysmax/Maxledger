import type { AppData } from "../types";

export type SafetyCopyResult =
  /** There was nothing to lose, so no copy was needed. */
  "not-needed" | "saved-cloud" | "saved-file" | "failed";

export interface SafetyCopyActions {
  hasCloudAccount: () => boolean;
  saveToCloud: (data: AppData) => Promise<void>;
  saveToFile: (data: AppData) => Promise<boolean>;
}

/**
 * Keeps a copy of the current data before a backup file replaces it, so a
 * wrong file can be undone. Cloud first; if that is not possible (signed out,
 * offline) a backup file is saved instead.
 */
export async function saveSafetyCopy(
  current: AppData,
  actions: SafetyCopyActions
): Promise<SafetyCopyResult> {
  if (current.transactions.length === 0 && current.pendingPayments.length === 0) {
    return "not-needed";
  }

  if (actions.hasCloudAccount()) {
    try {
      await actions.saveToCloud(current);
      return "saved-cloud";
    } catch (error) {
      console.warn("Could not save a cloud safety copy:", error);
    }
  }

  try {
    return (await actions.saveToFile(current)) ? "saved-file" : "failed";
  } catch (error) {
    console.warn("Could not save a safety copy file:", error);
    return "failed";
  }
}
