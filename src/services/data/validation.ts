import { round2 } from "../money/money";

/** Largest amount the app accepts, the same limit the transaction form uses. */
export const MAX_AMOUNT = 999_999_999_999;

export { round2 };

/** True for a real calendar date written as YYYY-MM-DD (not 2026-02-31). */
export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

const PLAIN_AMOUNT = /^(\d+\.?\d*|\.\d+)$/;

/**
 * Reads typed money as a plain decimal number. Number() alone also accepts
 * 1e3 (1000) and 0x10 (16), so the text is checked first. Commas such as
 * 1,00,000.50 are allowed. Returns null for anything else, including signs.
 */
export function readPlainAmount(value: string): number | null {
  const text = value.trim().replace(/,/g, "");

  if (!PLAIN_AMOUNT.test(text)) return null;

  const number = Number(text);

  return Number.isFinite(number) ? number : null;
}

/**
 * Reads an amount typed into a form. Returns it rounded to paise, or null when
 * it is empty, not a number, zero or negative after rounding, or too large.
 */
export function parseMoney(value: unknown): number | null {
  if (value === null || value === undefined) return null;

  const text = String(value).trim();

  if (text === "") return null;

  const number = readPlainAmount(text);

  if (number === null) return null;

  const rounded = round2(number);

  if (rounded <= 0 || rounded > MAX_AMOUNT) return null;

  return rounded;
}
