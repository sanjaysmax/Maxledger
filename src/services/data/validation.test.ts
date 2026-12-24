import { describe, expect, it } from "vitest";

import { parseMoney, readPlainAmount } from "./validation";
import { parseAllocation } from "../money/amountInput";

describe("readPlainAmount", () => {
  it("reads plain decimals and Indian-style commas", () => {
    expect(readPlainAmount("1250.50")).toBe(1250.5);
    expect(readPlainAmount(" 99 ")).toBe(99);
    expect(readPlainAmount(".5")).toBe(0.5);
    expect(readPlainAmount("1,00,000.50")).toBe(100000.5);
  });

  it("refuses exponent, hex, signs and words", () => {
    for (const text of ["1e3", "0x10", "+5", "-5", "abc", "", "1.2.3", "Infinity"]) {
      expect(readPlainAmount(text)).toBeNull();
    }
  });
});

describe("parseMoney and parseAllocation", () => {
  it("do not turn 1e3 or 0x10 into a valid amount", () => {
    expect(parseMoney("1e3")).toBeNull();
    expect(parseMoney("0x10")).toBeNull();
    expect(parseAllocation("1e3")).toBeNull();
    expect(parseAllocation("0x10")).toBeNull();
  });

  it("still accept normal amounts", () => {
    expect(parseMoney("1,00,000.50")).toBe(100000.5);
    expect(parseMoney("10.005")).toBe(10.01);
    expect(parseAllocation("99.5")).toBe(99.5);
  });

  it("still refuse zero, negative and too large", () => {
    expect(parseMoney("0")).toBeNull();
    expect(parseMoney("-5")).toBeNull();
    expect(parseMoney("1000000000000")).toBeNull();
  });
});
