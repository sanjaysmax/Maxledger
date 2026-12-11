import { Preferences } from "@capacitor/preferences";
import { toPaise } from "./money";

/**
 * Custom starting amount for the Planner forecast (a what-if).
 * - Saved on this device only (Capacitor Preferences), not in the app data,
 *   so backups, sync and every total on Home stay exactly as recorded.
 * - Stored as whole paise.
 */
const KEY = "maxledger_planner_start_paise";

/** Largest amount accepted, in rupees. Guards against typing mistakes. */
export const MAX_START_RUPEES = 100_000_000;

/**
 * Turns what the person typed into whole paise, or null if it is not a valid
 * amount. Accepts commas, an optional rupee sign and a leading minus.
 */
export function parseStartAmount(input: string): number | null {
  const cleaned = input.replace(/[₹,\s]/g, "");

  if (!/^-?\d+(\.\d{1,2})?$/.test(cleaned)) return null;

  const rupees = Number(cleaned);

  if (!Number.isFinite(rupees) || Math.abs(rupees) > MAX_START_RUPEES) return null;

  return toPaise(rupees);
}

/** Reads a saved value back. Anything unreadable counts as "not set". */
export function parseStoredStart(value: string | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;

  const paise = Number(value);

  return Number.isSafeInteger(paise) ? paise : null;
}

export async function loadPlannerStart(): Promise<number | null> {
  try {
    const { value } = await Preferences.get({ key: KEY });

    return parseStoredStart(value);
  } catch {
    return null;
  }
}

/** Pass null to go back to the actual balance. Never throws. */
export async function savePlannerStart(paise: number | null): Promise<void> {
  try {
    if (paise === null) await Preferences.remove({ key: KEY });
    else await Preferences.set({ key: KEY, value: String(paise) });
  } catch {
    // The choice still applies for this session.
  }
}
