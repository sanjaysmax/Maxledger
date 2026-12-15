import { afterEach, describe, expect, it, vi } from "vitest";
import { localToday } from "./pendingMath";

describe("localToday", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("uses the phone's date, not the UTC date (India, UTC+5:30)", () => {
    vi.useFakeTimers();
    // 19:00 UTC on 13 Dec is 00:30 on 14 Dec in India.
    vi.setSystemTime(new Date("2026-12-13T19:00:00Z"));
    vi.spyOn(Date.prototype, "getTimezoneOffset").mockReturnValue(-330);

    expect(localToday()).toBe("2026-12-14");
  });

  it("uses the previous UTC day for phones behind UTC (UTC-8)", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-14T03:00:00Z"));
    vi.spyOn(Date.prototype, "getTimezoneOffset").mockReturnValue(480);

    expect(localToday()).toBe("2026-12-13");
  });
});
