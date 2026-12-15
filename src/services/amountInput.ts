import { money } from "./format";
import { fromPaise, round2, toPaise } from "./money";
import { MAX_AMOUNT, parseMoney } from "./validation";

/**
 * Reads one member's share of an event. Zero is allowed when it is typed as
 * zero. Anything that would silently round down to zero (0.001), is negative,
 * is not a number or is above the app limit is refused.
 */
export function parseAllocation(text: string): number | null {
  const trimmed = text.trim();

  if (trimmed === "") return null;

  const value = Number(trimmed);

  if (!Number.isFinite(value) || value < 0) return null;

  const rounded = round2(value);

  if (value > 0 && rounded === 0) return null;
  if (rounded > MAX_AMOUNT) return null;

  return rounded;
}

/**
 * Splits a total into equal shares in whole paise. The first person gets any
 * leftover paise, so the shares always add up to the total exactly. Returns
 * null when there is nobody to pay or a share would be under one paisa.
 */
export function splitEqually(total: number, count: number): number[] | null {
  if (!Number.isInteger(count) || count <= 0) return null;

  const totalPaise = toPaise(total);
  const eachPaise = Math.floor(totalPaise / count);

  if (eachPaise <= 0) return null;

  const leftover = totalPaise - eachPaise * count;

  return Array.from({ length: count }, (_, index) =>
    fromPaise(eachPaise + (index === 0 ? leftover : 0))
  );
}

/**
 * Checks a payment typed against what is still pending. `amount` is the value
 * to save (already in whole paise) or null when the entry is not acceptable.
 */
export function checkPaymentAmount(
  raw: string,
  pending: number | null
): { amount: number | null; message: string } {
  const amount = parseMoney(raw);

  if (amount === null) {
    return { amount: null, message: "Enter a valid payment amount." };
  }

  if (pending !== null && toPaise(amount) > toPaise(pending)) {
    return {
      amount: null,
      message: `Payment cannot exceed the pending amount (${money(pending)}).`
    };
  }

  return { amount, message: "" };
}
