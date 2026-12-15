import { describe, expect, it } from "vitest";
import { awayMs, shouldLockAfterAway } from "./appLockMath";

const DAY = 86_400_000;

describe("awayMs", () => {
  it("uses the phone clock when there is no native timer", () => {
    expect(awayMs({ wall: 1000, elapsed: null }, { wall: 61_000, elapsed: null })).toBe(
      60_000
    );
  });

  it("uses the native timer when the phone date was moved back", () => {
    const hidden = { wall: 10 * DAY, elapsed: 5000 };
    const now = { wall: 9 * DAY, elapsed: 5000 + 300_000 };
    expect(awayMs(hidden, now)).toBe(300_000);
  });

  it("takes the longer of the two when the clocks disagree", () => {
    const hidden = { wall: 0, elapsed: 5000 };
    expect(awayMs(hidden, { wall: 600_000, elapsed: 6000 })).toBe(600_000);
  });

  it("ignores the native timer after a restart (it starts again from zero)", () => {
    const hidden = { wall: 0, elapsed: 900_000 };
    expect(awayMs(hidden, { wall: 120_000, elapsed: 3000 })).toBe(120_000);
  });
});

describe("shouldLockAfterAway", () => {
  it("does not lock when the app was never hidden", () => {
    expect(shouldLockAfterAway(null, { wall: 5, elapsed: 5 }, 0)).toBe(false);
  });

  it("locks after the delay and not before", () => {
    const hidden = { wall: 0, elapsed: 0 };
    expect(shouldLockAfterAway(hidden, { wall: 59_999, elapsed: 59_999 }, 60_000)).toBe(
      false
    );
    expect(shouldLockAfterAway(hidden, { wall: 60_000, elapsed: 60_000 }, 60_000)).toBe(
      true
    );
  });

  it("locks when the phone date was moved back and the time away was long", () => {
    const hidden = { wall: 10 * DAY, elapsed: 1000 };
    const now = { wall: 9 * DAY, elapsed: 1000 + 3_600_000 };
    expect(shouldLockAfterAway(hidden, now, 60_000)).toBe(true);
  });

  it("locks when the date went backwards and there is no native timer to check", () => {
    const hidden = { wall: 10 * DAY, elapsed: null };
    const now = { wall: 9 * DAY, elapsed: null };
    expect(shouldLockAfterAway(hidden, now, 60_000)).toBe(true);
  });

  it("does not lock after a short real absence even if the date was moved back", () => {
    const hidden = { wall: 10 * DAY, elapsed: 1000 };
    const now = { wall: 10 * DAY - 5000, elapsed: 1000 + 5000 };
    expect(shouldLockAfterAway(hidden, now, 60_000)).toBe(false);
  });
});
