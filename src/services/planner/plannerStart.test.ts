import { describe, expect, it } from "vitest";
import { formatAmountInput, parseStartAmount, parseStoredStart } from "./plannerStart";
import { buildForecast, forecastWindow, type ForecastInput } from "./forecast";
import type { Transaction } from "../../types";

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
    expect(parseStartAmount("250.")).toBe(25000);
    expect(parseStartAmount(".5")).toBe(50);
    expect(parseStartAmount("-40")).toBe(-4000);
  });

  it("rejects empty, text and too many decimals", () => {
    expect(parseStartAmount("")).toBeNull();
    expect(parseStartAmount("abc")).toBeNull();
    expect(parseStartAmount("10.123")).toBeNull();
    expect(parseStartAmount("999999999999")).toBeNull();
  });
});

describe("formatAmountInput", () => {
  it("groups the whole part the Indian way", () => {
    expect(formatAmountInput("100")).toBe("100");
    expect(formatAmountInput("1000")).toBe("1,000");
    expect(formatAmountInput("123456")).toBe("1,23,456");
    expect(formatAmountInput("12345678")).toBe("1,23,45,678");
    expect(formatAmountInput("1,23,456")).toBe("1,23,456");
  });

  it("keeps a trailing dot, limits decimals to two and drops junk", () => {
    expect(formatAmountInput("250.")).toBe("250.");
    expect(formatAmountInput("250.567")).toBe("250.56");
    expect(formatAmountInput("2a5b0")).toBe("250");
    expect(formatAmountInput("1.2.3")).toBe("1.23");
    expect(formatAmountInput("007")).toBe("7");
  });

  it("keeps a leading minus and handles empty input", () => {
    expect(formatAmountInput("-1500")).toBe("-1,500");
    expect(formatAmountInput("")).toBe("");
    expect(formatAmountInput("-")).toBe("-");
  });

  it("round-trips through parseStartAmount", () => {
    expect(parseStartAmount(formatAmountInput("1234567.5"))).toBe(123456750);
  });
});

describe("parseStoredStart", () => {
  it("treats missing or bad values as not set", () => {
    expect(parseStoredStart(null)).toBeNull();
    expect(parseStoredStart("")).toBeNull();
    expect(parseStoredStart("x")).toBeNull();
    expect(parseStoredStart('{"paise":"1"}')).toBeNull();
    expect(parseStoredStart("[]")).toBeNull();
  });

  it("reads the saved amount and the day it was set", () => {
    expect(parseStoredStart('{"paise":10000,"setOn":"2026-12-11"}')).toEqual({
      paise: 10000,
      setOn: "2026-12-11"
    });
    expect(parseStoredStart('{"paise":0,"setOn":"2026-12-11"}')?.paise).toBe(0);
  });

  it("still reads the older plain-number save", () => {
    expect(parseStoredStart("10000")).toEqual({ paise: 10000, setOn: "" });
    expect(parseStoredStart("0")).toEqual({ paise: 0, setOn: "" });
  });
});

describe("buildForecast with a custom starting amount", () => {
  const range = forecastWindow("7d", TODAY, { from: TODAY, to: TODAY })!;

  it("starts from the custom amount and keeps the actual balance", () => {
    const result = buildForecast(input([tx]), {
      window: range,
      today: TODAY,
      startingBalancePaise: 10000
    });

    expect(result.openingPaise).toBe(10000);
    expect(result.closingPaise).toBe(10000);
    expect(result.actualBalancePaise).toBe(231400);
    expect(result.startOverridden).toBe(true);
  });

  it("allows 0 as a start", () => {
    const result = buildForecast(input([tx]), {
      window: range,
      today: TODAY,
      startingBalancePaise: 0
    });

    expect(result.openingPaise).toBe(0);
    expect(result.startOverridden).toBe(true);
  });

  it("uses the recorded balance when no custom amount is set", () => {
    const result = buildForecast(input([tx]), {
      window: range,
      today: TODAY,
      startingBalancePaise: null
    });

    expect(result.openingPaise).toBe(231400);
    expect(result.startOverridden).toBe(false);
  });
});
