import { describe, expect, it } from "vitest";
import { atHour, dateKey, daysBetween, pad2 } from "./dates";
import { isRealDate } from "../planner/recurrence";

describe("shared date helpers", () => {
  it("counts whole days across month, leap day and year ends", () => {
    expect(daysBetween("2028-02-28", "2028-03-01")).toBe(2);
    expect(daysBetween("2026-12-31", "2027-01-01")).toBe(1);
    expect(daysBetween("2026-03-10", "2026-03-01")).toBe(-9);
    expect(daysBetween("2026-03-10", "2026-03-10")).toBe(0);
  });

  it("builds a local time on a day, rolling over when days are added", () => {
    expect(atHour("2026-12-31", 9)).toEqual(new Date(2026, 11, 31, 9));
    expect(atHour("2026-12-31", 18, 1)).toEqual(new Date(2027, 0, 1, 18));
  });

  it("pads to two digits", () => {
    expect([pad2(3), pad2(12)]).toEqual(["03", "12"]);
  });

  it("rejects dates that do not exist", () => {
    expect(isRealDate("2028-02-29")).toBe(true);
    expect(isRealDate("2026-02-29")).toBe(false);
    expect(isRealDate("2026-13-01")).toBe(false);
    expect(isRealDate("1 March")).toBe(false);
    expect(isRealDate(undefined)).toBe(false);
  });
});

describe("dateKey", () => {
  it("writes the local date as YYYY-MM-DD", () => {
    expect(dateKey(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });
});
