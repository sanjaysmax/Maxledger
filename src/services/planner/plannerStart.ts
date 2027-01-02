import { Preferences } from "@capacitor/preferences";
import { toPaise } from "../money/money";

/**
 * Custom starting amount for the Planner forecast (a what-if).
 * - Saved on this device only (Capacitor Preferences), not in the app data,
 *   so backups, sync and every total on Home stay exactly as recorded.
 * - Kept separately for each account.
 * - Stored as whole paise, with the day it was set, because "money I have
 *   today" goes out of date as days pass.
 */
const KEY = "maxledger_planner_start_paise";

/** One key per account. accountKeys.ts lists it for "Delete account". */
const userKey = (uid: string): string => `${KEY}_${uid}`;

/** Largest amount accepted, in rupees. Guards against typing mistakes. */
export const MAX_START_RUPEES = 100_000_000;

export interface PlannerStart {
  paise: number;
  /** Local date (YYYY-MM-DD) the amount was set on. Empty for older saves. */
  setOn: string;
}

/**
 * Turns what the person typed into whole paise, or null if it is not a valid
 * amount. Accepts commas, an optional rupee sign and a leading minus.
 */
export function parseStartAmount(input: string): number | null {
  const cleaned = input.replace(/[₹,\s]/g, "");

  if (!/^-?(\d+\.?\d{0,2}|\.\d{1,2})$/.test(cleaned)) return null;

  const rupees = Number(cleaned);

  if (!Number.isFinite(rupees) || Math.abs(rupees) > MAX_START_RUPEES) return null;

  return toPaise(rupees);
}

/**
 * Tidies a field while the person types: keeps digits, one minus at the start
 * and at most one decimal point with two decimals, and groups the whole part
 * the Indian way (12,34,567). Anything else typed is dropped.
 */
export function formatAmountInput(raw: string): string {
  const text = raw.replace(/[₹,\s]/g, "");
  const negative = text.startsWith("-");
  const body = text.replace(/[^0-9.]/g, "");
  const dot = body.indexOf(".");
  const whole = (dot === -1 ? body : body.slice(0, dot)).replace(/^0+(?=\d)/, "");
  const decimals =
    dot === -1
      ? null
      : body
          .slice(dot + 1)
          .replace(/\./g, "")
          .slice(0, 2);

  const grouped =
    whole.length > 3
      ? `${whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${whole.slice(-3)}`
      : whole;

  return `${negative ? "-" : ""}${grouped}${decimals === null ? "" : `.${decimals}`}`;
}

/** Reads a saved value back. Anything unreadable counts as "not set". */
export function parseStoredStart(value: string | null | undefined): PlannerStart | null {
  if (value === null || value === undefined || value === "") return null;

  // Older saves were just the number of paise.
  if (/^-?\d+$/.test(value)) {
    const paise = Number(value);

    return Number.isSafeInteger(paise) ? { paise, setOn: "" } : null;
  }

  try {
    const parsed: unknown = JSON.parse(value);

    if (typeof parsed !== "object" || parsed === null) return null;

    const { paise, setOn } = parsed as { paise?: unknown; setOn?: unknown };

    if (typeof paise !== "number" || !Number.isSafeInteger(paise)) return null;

    return { paise, setOn: typeof setOn === "string" ? setOn : "" };
  } catch {
    return null;
  }
}

export async function loadPlannerStart(uid: string): Promise<PlannerStart | null> {
  try {
    // Older versions kept one amount for the whole phone. Whose it was is not
    // known, so it is removed rather than shown to the wrong person.
    await Preferences.remove({ key: KEY });

    const { value } = await Preferences.get({ key: userKey(uid) });

    return parseStoredStart(value);
  } catch {
    return null;
  }
}

/** Pass null to go back to the actual balance. Never throws. */
export async function savePlannerStart(
  uid: string,
  start: PlannerStart | null
): Promise<void> {
  try {
    const key = userKey(uid);

    if (start === null) await Preferences.remove({ key });
    else await Preferences.set({ key, value: JSON.stringify(start) });
  } catch {
    // The choice still applies for this session.
  }
}
