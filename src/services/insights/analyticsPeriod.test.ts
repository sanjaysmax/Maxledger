import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  dateFromKey,
  defaultAnalyticsPeriod,
  describePeriod,
  monthKey,
  msUntilNextDay,
  shiftMonthKey,
  yearOptions
} from "./analyticsPeriod";

describe("monthKey", () => {
  it("pads the month", () => {
    expect(monthKey(new Date(2026, 0, 5))).toBe("2026-01");
    expect(monthKey(new Date(2026, 10, 30))).toBe("2026-11");
  });
});

describe("shiftMonthKey", () => {
  it("moves forward and back", () => {
    expect(shiftMonthKey("2026-05", 1)).toBe("2026-06");
    expect(shiftMonthKey("2026-05", -1)).toBe("2026-04");
    expect(shiftMonthKey("2026-05", 0)).toBe("2026-05");
  });

  it("crosses year boundaries", () => {
    expect(shiftMonthKey("2026-12", 1)).toBe("2027-01");
    expect(shiftMonthKey("2026-01", -1)).toBe("2025-12");
    expect(shiftMonthKey("2026-01", -13)).toBe("2024-12");
    expect(shiftMonthKey("2026-03", 24)).toBe("2028-03");
  });

  it("returns null for an empty or malformed month", () => {
    expect(shiftMonthKey("", 1)).toBeNull();
    expect(shiftMonthKey("2026", 1)).toBeNull();
    expect(shiftMonthKey("abcd-ef", -1)).toBeNull();
    expect(shiftMonthKey("2026-00", 1)).toBeNull();
  });
});

describe("yearOptions", () => {
  it("always offers the current year", () => {
    expect(yearOptions([], 2026)).toEqual([2026]);
  });

  it("adds every transaction year once, newest first", () => {
    const list = [
      { date: "2024-03-01" },
      { date: "2026-02-10" },
      { date: "2024-12-31" },
      { date: "2025-07-04" }
    ];

    expect(yearOptions(list, 2026)).toEqual([2026, 2025, 2024]);
  });

  it("keeps a year later than the current one", () => {
    expect(yearOptions([{ date: "2027-01-01" }], 2026)).toEqual([2027, 2026]);
  });

  it("ignores dates that have no usable year", () => {
    expect(yearOptions([{ date: "" }, { date: "xxxx-01-01" }], 2026)).toEqual([2026]);
  });
});

describe("defaultAnalyticsPeriod", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 12, 10, 0, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("starts on this month with the year so far as the custom range", () => {
    expect(defaultAnalyticsPeriod()).toEqual({
      mode: "monthly",
      month: "2026-11",
      year: "2026",
      from: "2026-01-01",
      to: "2026-11-12"
    });
  });

  it("is read fresh on every call, not fixed at load", () => {
    vi.setSystemTime(new Date(2027, 0, 2, 10, 0, 0));

    expect(defaultAnalyticsPeriod()).toMatchObject({
      month: "2027-01",
      year: "2027",
      from: "2027-01-01",
      to: "2027-01-02"
    });
  });
});

describe("msUntilNextDay", () => {
  it("counts to one second past the next local midnight", () => {
    expect(msUntilNextDay(new Date(2026, 10, 12, 23, 59, 0))).toBe(61_000);
    expect(msUntilNextDay(new Date(2026, 10, 12, 23, 59, 59))).toBe(2_000);
    expect(msUntilNextDay(new Date(2026, 10, 12, 0, 0, 0))).toBe(86_401_000);
  });

  it("lands on the first day of the next month at a month end", () => {
    const now = new Date(2026, 10, 30, 23, 59, 59);
    const after = new Date(now.getTime() + msUntilNextDay(now));

    expect(monthKey(after)).toBe("2026-12");
    expect(after.getDate()).toBe(1);
  });

  it("lands on the next year at the end of December", () => {
    const now = new Date(2026, 11, 31, 12, 0, 0);
    const after = new Date(now.getTime() + msUntilNextDay(now));

    expect(monthKey(after)).toBe("2027-01");
  });
});

describe("dateFromKey", () => {
  it("reads a day as local midnight with no timezone shift", () => {
    const date = dateFromKey("2026-11-30");

    expect(date.getFullYear()).toBe(2026);
    expect(date.getMonth()).toBe(10);
    expect(date.getDate()).toBe(30);
    expect(date.getHours()).toBe(0);
  });
});

describe("describePeriod", () => {
  const period = {
    mode: "monthly" as const,
    month: "2026-12",
    year: "2026",
    from: "2026-01-01",
    to: "2026-12-24"
  };

  it("names a month, a year and a range", () => {
    expect(describePeriod(period)).toBe("December 2026");
    expect(describePeriod({ ...period, mode: "yearly" })).toBe("2026");
    expect(describePeriod({ ...period, mode: "custom" })).toBe(
      "2026-01-01 to 2026-12-24"
    );
  });

  it("asks for a range when a date is missing", () => {
    expect(describePeriod({ ...period, mode: "custom", to: "" })).toBe(
      "Select date range"
    );
  });
});
