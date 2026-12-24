import { describe, expect, it } from "vitest";

import { RECENT_SIGN_IN_MS, isRecentSignIn } from "./recentSignIn";

const NOW = Date.parse("2026-12-16T12:00:00Z");

describe("isRecentSignIn", () => {
  it("accepts a sign-in a minute ago", () => {
    expect(isRecentSignIn("2026-12-16T11:59:00Z", NOW)).toBe(true);
  });

  it("accepts exactly the limit and refuses one second past it", () => {
    const edge = new Date(NOW - RECENT_SIGN_IN_MS).toISOString();
    const past = new Date(NOW - RECENT_SIGN_IN_MS - 1000).toISOString();

    expect(isRecentSignIn(edge, NOW)).toBe(true);
    expect(isRecentSignIn(past, NOW)).toBe(false);
  });

  it("refuses an old sign-in", () => {
    expect(isRecentSignIn("2026-12-01T00:00:00Z", NOW)).toBe(false);
  });

  it("fails closed on missing or unreadable dates", () => {
    expect(isRecentSignIn(null, NOW)).toBe(false);
    expect(isRecentSignIn(undefined, NOW)).toBe(false);
    expect(isRecentSignIn("not a date", NOW)).toBe(false);
  });

  it("allows a small clock difference into the future", () => {
    expect(isRecentSignIn("2026-12-16T12:00:30Z", NOW)).toBe(true);
  });
});
