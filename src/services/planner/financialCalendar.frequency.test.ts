// MAX-AUDIT-118: no repeat choice may show its code word.
import { describe, expect, it } from "vitest";
import { FREQUENCY } from "./financialCalendar";

describe("repeat wording", () => {
  it("has words for half-yearly", () => {
    expect(FREQUENCY.half_yearly).toBe("every 6 months");
  });
});
