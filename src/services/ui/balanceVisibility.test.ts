import { describe, expect, it } from "vitest";
import { parseBalanceVisible } from "./balanceVisibility";

describe("parseBalanceVisible", () => {
  it("shows amounts when nothing was saved", () => {
    expect(parseBalanceVisible(null)).toBe(true);
    expect(parseBalanceVisible(undefined)).toBe(true);
  });

  it("hides amounts only for a saved 'hidden'", () => {
    expect(parseBalanceVisible("hidden")).toBe(false);
    expect(parseBalanceVisible("shown")).toBe(true);
  });

  it("ignores unknown saved values", () => {
    expect(parseBalanceVisible("")).toBe(true);
    expect(parseBalanceVisible("false")).toBe(true);
  });
});
