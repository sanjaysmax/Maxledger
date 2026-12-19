import type { Change } from "./insights";

/** Rupees with en-IN grouping and no paise: ₹1,23,456. */
export const currency = (amount: number) =>
  `₹${amount.toLocaleString("en-IN", {
    maximumFractionDigits: 0
  })}`;

/** Rupees with the minus sign in front: -₹3,000. */
export const signedCurrency = (amount: number) =>
  amount < 0 ? `-${currency(-amount)}` : currency(amount);

/** Short rupees for chart axes: ₹1.5K, ₹2L, ₹1Cr. */
export const compactCurrency = (amount: number) => {
  if (amount >= 10000000) return `₹${+(amount / 10000000).toFixed(1)}Cr`;
  if (amount >= 100000) return `₹${+(amount / 100000).toFixed(1)}L`;
  if (amount >= 1000) return `₹${+(amount / 1000).toFixed(1)}K`;
  return `₹${amount}`;
};

/** "November 2026" for a "YYYY-MM" month. */
export const monthName = (month: string) => {
  const [year, mon] = month.split("-").map(Number);

  return new Date(year, mon - 1, 1).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric"
  });
};

/** "12 Nov 2026" for a "YYYY-MM-DD" date. */
export const dateLabel = (date: string) => {
  const [year, month, day] = date.split("-").map(Number);

  return new Date(year, month - 1, day).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
};

/** "▲ ₹200 (20%)", "▼ ₹250 (25%)", "▲ ₹300 (new)" or "No change". */
export function describeChange(item: Change): string {
  if (item.change === 0) return "No change";

  const arrow = item.change > 0 ? "▲" : "▼";
  const size = currency(Math.abs(item.change));
  const percent = item.percent === null ? "new" : `${Math.abs(item.percent).toFixed(0)}%`;

  return `${arrow} ${size} (${percent})`;
}

/** Colour for a change. For expenses, going up is the bad direction. */
export function changeTone(item: Change, upIsGood: boolean): string {
  if (item.change === 0) return "";

  return item.change > 0 === upIsGood ? "income" : "expense";
}

/**
 * One or two plain sentences that say what the main chart shows, for people
 * who cannot see it. Counts and a maximum only; it adds no new figures.
 */
export function describeTrend(
  data: { month: string; income: number; expenses: number }[]
): string {
  const active = data.filter(point => point.income > 0 || point.expenses > 0);

  if (active.length === 0) return "";

  const covered = active.filter(point => point.income >= point.expenses).length;
  const highest = active.reduce((best, point) =>
    point.expenses > best.expenses ? point : best
  );

  const sentences = [
    `Income covered spending in ${covered} of ${active.length} ${
      active.length === 1 ? "month" : "months"
    }.`
  ];

  if (highest.expenses > 0) {
    sentences.push(
      `Spending was highest in ${highest.month} at ${currency(highest.expenses)}.`
    );
  }

  return sentences.join(" ");
}

/** The savings rate held between 0 and 100, for the meter and its fill. */
export const clampRate = (rate: number) => Math.min(100, Math.max(0, rate));

/** The sentence under the savings meter. */
export function savingsRateText(
  totalIncome: number,
  totalExpenses: number,
  savingsRate: number
): string {
  if (totalIncome <= 0) {
    return totalExpenses > 0 ? "No income in this period" : "No activity in this period";
  }

  return savingsRate >= 0
    ? `Saving ${savingsRate.toFixed(1)}% of income`
    : `Spent ${(100 - savingsRate).toFixed(1)}% of income`;
}
