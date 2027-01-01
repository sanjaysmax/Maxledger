import { afterEach, describe, expect, it, vi } from "vitest";
import { formatDateTime12, formatTime12, today } from "./format";

describe("12-hour times", () => {
  it("converts 24-hour times", () => {
    expect(formatTime12("00:05")).toBe("12:05 AM");
    expect(formatTime12("12:00")).toBe("12:00 PM");
    expect(formatTime12("18:30")).toBe("6:30 PM");
    expect(formatTime12("")).toBe("");
  });

  it("formats a date and time with AM/PM", () => {
    expect(formatDateTime12(new Date(2026, 10, 9, 0, 7))).toBe("9 Nov 2026, 12:07 AM");
    expect(formatDateTime12(new Date(2026, 10, 9, 15, 45))).toBe("9 Nov 2026, 3:45 PM");
  });
});

describe("today", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("uses the phone's date, not the UTC date (India, UTC+5:30)", () => {
    vi.stubEnv("TZ", "Asia/Kolkata");
    // 19:00 UTC on 13 Dec is 00:30 on 14 Dec in India.
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-13T19:00:00Z"));

    expect(today()).toBe("2026-12-14");
  });

  it("uses the previous UTC day for phones behind UTC (UTC-8)", () => {
    vi.stubEnv("TZ", "America/Los_Angeles");
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-14T03:00:00Z"));

    expect(today()).toBe("2026-12-13");
  });
});
