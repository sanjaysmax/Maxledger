import type { AppData } from "../../types";
import { DEFAULT_CATEGORIES } from "./dataMerge";
import { PRESET_CATEGORIES } from "../cash/eventCategories";

export type SafetyCopyResult =
  /** There was nothing to lose, so no copy was needed. */
  "not-needed" | "saved-cloud" | "saved-file" | "failed";

export interface SafetyCopyActions {
  hasCloudAccount: () => boolean;
  saveToCloud: (data: AppData) => Promise<void>;
  saveToFile: (data: AppData) => Promise<boolean>;
}

const STARTER_CATEGORY_IDS = new Set(DEFAULT_CATEGORIES.map(category => category.id));
const STARTER_EVENT_CATEGORIES = new Set(
  PRESET_CATEGORIES.map(name => name.toLowerCase())
);

/**
 * True when the ledger holds anything the user made, so replacing it would
 * lose something. Every collection counts, not only transactions and pending
 * payments. Starter categories do not count.
 */
export function hasUserData(data: AppData): boolean {
  const filled = (items?: unknown[]) => Array.isArray(items) && items.length > 0;

  if (
    filled(data.transactions) ||
    filled(data.pendingPayments) ||
    filled(data.accounts) ||
    filled(data.budgets) ||
    filled(data.teamMembers) ||
    filled(data.cashDistributions) ||
    filled(data.recurringEntries) ||
    filled(data.eventClients)
  ) {
    return true;
  }

  return (
    (data.categories || []).some(category => !STARTER_CATEGORY_IDS.has(category.id)) ||
    (data.eventCategories || []).some(
      category => !STARTER_EVENT_CATEGORIES.has((category.name || "").toLowerCase())
    )
  );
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
  if (!hasUserData(current)) {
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
