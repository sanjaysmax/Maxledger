import { describe, expect, it } from "vitest";
import type { RecurringEntry } from "../../types";
import { describeFrequency, nextDueInfo } from "./recurringLabels";

const item = (extra: Partial<RecurringEntry>) => extra as RecurringEntry;

describe("recurring labels", () => {
  it("names the repeat, with the count for a custom one", () => {
    expect(describeFrequency(item({ frequency: "quarterly" }))).toBe("Quarterly");
    const custom = { frequency: "custom" as const, intervalUnit: "weeks" as const };
    expect(describeFrequency(item({ ...custom, interval: 1 }))).toBe("Every week");
    expect(describeFrequency(item({ ...custom, interval: 3 }))).toBe("Every 3 weeks");
  });

  it("says how soon the next date is", () => {
    const tone = (date: string) => nextDueInfo(date, "2026-06-15").tone;
    expect(tone("2026-06-14")).toBe("late");
    expect(tone("2026-06-15")).toBe("soon");
    expect(tone("2026-06-22")).toBe("soon");
    expect(tone("2026-06-23")).toBe("calm");
    expect(nextDueInfo("2026-06-13", "2026-06-15").text).toMatch(/^Overdue by 2 days/);
  });
});
