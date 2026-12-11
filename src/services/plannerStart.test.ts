import { describe, expect, it } from "vitest";
import { parseStartAmount, parseStoredStart } from "./plannerStart";
import { buildForecast, forecastWindow, type ForecastInput } from "./forecast";
import type { Transaction } from "../types";

const TODAY = "2026-06-15";

const input = (transactions: Transaction[]): ForecastInput => ({
  transactions,
  pendingPayments: [],
  recurringEntries: [],
  cashDistributions: [],
  deletedTransactionIds: []
});

const tx: Transaction = {
  id: "t1",
  type: "income",
  amount: 2314,
  date: "2026-06-10",
  title: "Income",
  category: "General",
  createdAt: 1,
  updatedAt: 1
};

describe("parseStartAmount", () => {
  it("reads plain, comma, rupee-sign and decimal amounts", () => {
    expect(parseStartAmount("100")).toBe(10000);
    expect(parseStartAmount("₹1,250.50")).toBe(125050);
    expect(parseStartAmount("0")).toBe(0);
    expect(parseStartAmount("-40")).toBe(-4000);
  });

  it("rejects empty, text and too many decimals", () => {
    expect(parseStartAmount("")).toBeNull();
    expect(parseStartAmount("abc")).toBeNull();
    expect(parseStartAmount("10.123")).toBeNull();
    expect(parseStartAmount("999999999999")).toBeNull();
  });
});

describe("parseStoredStart", () => {
  it("treats missing or bad values as not set", () => {
    expect(parseStoredStart(null)).toBeNull();
    expect(parseStoredStart("")).toBeNull();
    expect(parseStoredStart("x")).toBeNull();
    expect(parseStoredStart("10000")).toBe(10000);
    expect(parseStoredStart("0")).toBe(0);
  });
});

describe("buildForecast with a custom starting amount", () => {
  const range = forecastWindow("7d", TODAY, { from: TODAY, to: TODAY })!;

  it("starts from the custom amount and keeps the actual balance", () => {
    const result = buildForecast(input([tx]), { window: range, today: TODAY, startingBalancePaise: 10000 });

    expect(result.openingPaise).toBe(10000);
    expect(result.closingPaise).toBe(10000);
    expect(result.actualBalancePaise).toBe(231400);
    expect(result.startOverridden).toBe(true);
  });

  it("allows 0 as a start", () => {
    const result = buildForecast(input([tx]), { window: range, today: TODAY, startingBalancePaise: 0 });

    expect(result.openingPaise).toBe(0);
    expect(result.startOverridden).toBe(true);
  });

  it("uses the recorded balance when no custom amount is set", () => {
    const result = buildForecast(input([tx]), { window: range, today: TODAY, startingBalancePaise: null });

    expect(result.openingPaise).toBe(231400);
    expect(result.startOverridden).toBe(false);
  });
});
