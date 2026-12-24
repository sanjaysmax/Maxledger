import { describe, expect, it } from "vitest";
import {
  changeTone,
  clampRate,
  compactCurrency,
  currency,
  dateLabel,
  describeChange,
  describeTrend,
  monthName,
  savingsRateText,
  signedCurrency
} from "./analyticsFormat";
import type { Change } from "./insights";

const change = (
  change: number,
  percent: number | null,
  current = 0,
  previous = 0
): Change => ({ current, previous, change, percent });

describe("currency", () => {
  it("uses en-IN grouping with no paise", () => {
    expect(currency(0)).toBe("₹0");
    expect(currency(999)).toBe("₹999");
    expect(currency(123456)).toBe("₹1,23,456");
    expect(currency(12345678)).toBe("₹1,23,45,678");
    expect(currency(1234.6)).toBe("₹1,235");
  });

  it("puts the minus sign in front for signedCurrency", () => {
    expect(signedCurrency(3000)).toBe("₹3,000");
    expect(signedCurrency(-3000)).toBe("-₹3,000");
    expect(signedCurrency(0)).toBe("₹0");
  });
});

describe("compactCurrency", () => {
  it("steps through K, L and Cr at the right boundaries", () => {
    expect(compactCurrency(999)).toBe("₹999");
    expect(compactCurrency(1000)).toBe("₹1K");
    expect(compactCurrency(1500)).toBe("₹1.5K");
    expect(compactCurrency(99999)).toBe("₹100K");
    expect(compactCurrency(100000)).toBe("₹1L");
    expect(compactCurrency(250000)).toBe("₹2.5L");
    expect(compactCurrency(10000000)).toBe("₹1Cr");
  });
});

describe("monthName and dateLabel", () => {
  it("names a YYYY-MM month", () => {
    expect(monthName("2026-11")).toBe("November 2026");
    expect(monthName("2026-01")).toBe("January 2026");
  });

  it("formats a YYYY-MM-DD date without a timezone shift", () => {
    expect(dateLabel("2026-11-12")).toBe("12 Nov 2026");
    expect(dateLabel("2026-01-01")).toBe("1 Jan 2026");
    expect(dateLabel("2026-12-31")).toBe("31 Dec 2026");
  });
});

describe("describeChange", () => {
  it("describes no change", () => {
    expect(describeChange(change(0, 0))).toBe("No change");
  });

  it("describes a rise with a percent", () => {
    expect(describeChange(change(200, 20))).toBe("▲ ₹200 (20%)");
  });

  it("describes a fall with the size and percent unsigned", () => {
    expect(describeChange(change(-250, -25))).toBe("▼ ₹250 (25%)");
  });

  it("says new when there is nothing to compare with", () => {
    expect(describeChange(change(300, null))).toBe("▲ ₹300 (new)");
  });
});

describe("changeTone", () => {
  it("has no tone when nothing changed", () => {
    expect(changeTone(change(0, 0), true)).toBe("");
    expect(changeTone(change(0, 0), false)).toBe("");
  });

  it("treats a rise as good for income and bad for expenses", () => {
    expect(changeTone(change(100, 10), true)).toBe("income");
    expect(changeTone(change(100, 10), false)).toBe("expense");
  });

  it("treats a fall as bad for income and good for expenses", () => {
    expect(changeTone(change(-100, -10), true)).toBe("expense");
    expect(changeTone(change(-100, -10), false)).toBe("income");
  });
});

describe("describeTrend", () => {
  it("is empty when no month has activity", () => {
    expect(describeTrend([])).toBe("");
    expect(describeTrend([{ month: "Jan", income: 0, expenses: 0 }])).toBe("");
  });

  it("counts months where income covered spending and names the peak", () => {
    const text = describeTrend([
      { month: "Jan", income: 5000, expenses: 2000 },
      { month: "Feb", income: 1000, expenses: 4000 },
      { month: "Mar", income: 3000, expenses: 3000 },
      { month: "Apr", income: 0, expenses: 0 }
    ]);

    expect(text).toBe(
      "Income covered spending in 2 of 3 months. Spending was highest in Feb at ₹4,000."
    );
  });

  it("uses the singular for one active month", () => {
    expect(describeTrend([{ month: "Jan", income: 500, expenses: 100 }])).toBe(
      "Income covered spending in 1 of 1 month. Spending was highest in Jan at ₹100."
    );
  });

  it("leaves out the peak sentence when there was no spending", () => {
    expect(describeTrend([{ month: "Jan", income: 500, expenses: 0 }])).toBe(
      "Income covered spending in 1 of 1 month."
    );
  });
});

describe("clampRate", () => {
  it("holds the rate between 0 and 100", () => {
    expect(clampRate(-50)).toBe(0);
    expect(clampRate(0)).toBe(0);
    expect(clampRate(42.5)).toBe(42.5);
    expect(clampRate(100)).toBe(100);
    expect(clampRate(250)).toBe(100);
  });
});

describe("savingsRateText", () => {
  it("explains an empty period", () => {
    expect(savingsRateText(0, 0, 0)).toBe("No activity in this period");
  });

  it("explains spending with no income", () => {
    expect(savingsRateText(0, 500, 0)).toBe("No income in this period");
  });

  it("reports a positive savings rate", () => {
    expect(savingsRateText(1000, 750, 25)).toBe("Saving 25.0% of income");
  });

  it("reports overspending as a share of income", () => {
    expect(savingsRateText(1000, 1250, -25)).toBe("Spent 125.0% of income");
  });

  it("treats a zero rate as saving", () => {
    expect(savingsRateText(1000, 1000, 0)).toBe("Saving 0.0% of income");
  });
});
