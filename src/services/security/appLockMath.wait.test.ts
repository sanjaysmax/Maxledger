import { describe, expect, it } from "vitest";
import { waitMsLeft } from "./appLockMath";

// A wrong-PIN wait of 30 seconds that started when the phone had been on for
// 100 seconds. The phone clock said 1,000,000 at that moment.
const lock = {
  lockedUntil: 1_000_000 + 30_000,
  lockStartElapsed: 100_000,
  lockedUntilElapsed: 130_000
};

describe("waitMsLeft", () => {
  it("counts down on the phone's own timer", () => {
    expect(waitMsLeft(lock, { wallNow: 1_010_000, elapsedNow: 110_000 })).toBe(20_000);
  });

  it("ignores a phone date moved forward by a day", () => {
    const wallMovedForward = 1_010_000 + 86_400_000;
    expect(waitMsLeft(lock, { wallNow: wallMovedForward, elapsedNow: 110_000 })).toBe(
      20_000
    );
  });

  it("ends the wait once the timer has run the full time", () => {
    expect(waitMsLeft(lock, { wallNow: 1_000_000, elapsedNow: 131_000 })).toBe(0);
  });

  it("falls back to the phone clock after a restart (timer starts again)", () => {
    expect(waitMsLeft(lock, { wallNow: 1_010_000, elapsedNow: 5_000 })).toBe(20_000);
  });

  it("falls back to the phone clock when there is no native timer", () => {
    expect(waitMsLeft(lock, { wallNow: 1_010_000, elapsedNow: null })).toBe(20_000);
  });

  it("falls back to the phone clock for a record saved by an older version", () => {
    expect(
      waitMsLeft({ lockedUntil: 1_030_000 }, { wallNow: 1_010_000, elapsedNow: 110_000 })
    ).toBe(20_000);
  });

  it("is zero when no wait is running", () => {
    expect(waitMsLeft({ lockedUntil: 0 }, { wallNow: 5, elapsedNow: 5 })).toBe(0);
  });
});
