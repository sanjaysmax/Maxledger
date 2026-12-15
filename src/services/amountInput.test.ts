import { describe, expect, it } from "vitest";
import { checkPaymentAmount, parseAllocation, splitEqually } from "./amountInput";

describe("parseAllocation", () => {
  it("accepts ordinary amounts and refuses zero", () => {
    expect(parseAllocation("1500")).toBe(1500);
    expect(parseAllocation(" 99.5 ")).toBe(99.5);
    expect(parseAllocation("0")).toBeNull();
    expect(parseAllocation("0.00")).toBeNull();
  });

  it("rounds to paise", () => {
    expect(parseAllocation("10.005")).toBe(10.01);
  });

  it("rejects empty, text, negative, huge and sub-paisa amounts", () => {
    expect(parseAllocation("")).toBeNull();
    expect(parseAllocation("abc")).toBeNull();
    expect(parseAllocation("-5")).toBeNull();
    expect(parseAllocation("1e30")).toBeNull();
    expect(parseAllocation("0.001")).toBeNull();
  });
});

describe("splitEqually", () => {
  it("splits evenly", () => {
    expect(splitEqually(300, 3)).toEqual([100, 100, 100]);
  });

  it("gives the leftover paise to the first person, and the shares add up", () => {
    const shares = splitEqually(100, 3);

    expect(shares).toEqual([33.34, 33.33, 33.33]);
  });

  it("returns null when a share would be under one paisa", () => {
    expect(splitEqually(0.02, 3)).toBeNull();
  });

  it("returns null for no people", () => {
    expect(splitEqually(100, 0)).toBeNull();
  });
});

describe("checkPaymentAmount", () => {
  it("accepts an amount up to the pending amount", () => {
    expect(checkPaymentAmount("250.5", 1000)).toEqual({ amount: 250.5, message: "" });
    expect(checkPaymentAmount("1000", 1000)).toEqual({ amount: 1000, message: "" });
  });

  it("rejects an amount that rounds to zero paise", () => {
    const result = checkPaymentAmount("0.001", 1000);

    expect(result.amount).toBeNull();
    expect(result.message).toBe("Enter a valid payment amount.");
  });

  it("rejects empty, text, zero and negative", () => {
    for (const raw of ["", "abc", "0", "-3"]) {
      expect(checkPaymentAmount(raw, 1000).amount).toBeNull();
    }
  });

  it("rejects more than pending, compared in whole paise", () => {
    const result = checkPaymentAmount("1000.01", 1000);

    expect(result.amount).toBeNull();
    expect(result.message).toMatch(/cannot exceed the pending amount/);
  });

  it("does not compare to pending when it is unknown", () => {
    expect(checkPaymentAmount("5", null)).toEqual({ amount: 5, message: "" });
  });
});
