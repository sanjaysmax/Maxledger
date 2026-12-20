import { Preferences } from "@capacitor/preferences";

/**
 * Whether the balance eye is on "show". Saved on this device only (Capacitor
 * Preferences), not in the app data, so it is never synced or backed up and
 * changes no saved ledger.
 */
const KEY = "maxledger_balance_visible";

/** Pure rule: only a saved "hidden" hides amounts. Anything else shows them. */
export function parseBalanceVisible(stored: string | null | undefined): boolean {
  return stored !== "hidden";
}

export async function loadBalanceVisible(): Promise<boolean> {
  try {
    const { value } = await Preferences.get({ key: KEY });
    return parseBalanceVisible(value);
  } catch {
    return true;
  }
}

export async function saveBalanceVisible(visible: boolean): Promise<void> {
  try {
    await Preferences.set({ key: KEY, value: visible ? "shown" : "hidden" });
  } catch {
    // The eye still works for this session if storage is unavailable.
  }
}
