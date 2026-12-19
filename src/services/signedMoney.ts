/**
 * Formats a figure that can be negative as "−₹1,200" (a real minus sign before
 * the rupee), not "₹-1,200". `money` is the screen's own formatter, so grouping,
 * rounding and the hidden-balance mask stay exactly as they were. When the
 * balance is hidden (no digits in the output) no sign is added, so a hidden
 * figure never shows whether it is negative. Display only.
 */
export function signedMoney(money: (amount: number) => string, amount: number): string {
  const text = money(Math.abs(amount));

  return amount < 0 && /\d/.test(text) ? `−${text}` : text;
}
