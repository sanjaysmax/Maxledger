import { describe, expect, it } from "vitest";
import {
  MAX_TRANSACTION_AMOUNT,
  isValidDateString,
  onlyErrors,
  validateAmount,
  validateCategory,
  validateDate,
  validateOptionalDate,
  validateTitle
} from "./transactionFormRules";
import { round2 } from "../money/money";

describe("transaction form rules", () => {
  it("accepts real dates only", () => {
    expect(isValidDateString("2026-12-05")).toBe(true);
    expect(isValidDateString("2024-02-29")).toBe(true);
    expect(isValidDateString("2026-02-29")).toBe(false);
    expect(isValidDateString("2026-13-01")).toBe(false);
    expect(isValidDateString("")).toBe(false);
    expect(isValidDateString("5/12/2026")).toBe(false);
  });

  it("requires a name", () => {
    expect(validateTitle("Event payment")).toBe("");
    expect(validateTitle("   ")).toBe("Enter a name for this transaction.");
  });

  it("checks the amount after rounding to paise", () => {
    expect(validateAmount("1250.50")).toBe("");
    expect(validateAmount("0.01")).toBe("");
    expect(validateAmount("")).toBe("Enter an amount greater than ₹0.");
    expect(validateAmount("0")).toBe("Enter an amount greater than ₹0.");
    expect(validateAmount("0.004")).toBe("Enter an amount greater than ₹0.");
    expect(validateAmount("-5")).toBe("Enter an amount greater than ₹0.");
    expect(validateAmount("abc")).toBe("Enter an amount greater than ₹0.");
    expect(validateAmount(String(MAX_TRANSACTION_AMOUNT))).toBe("");
    expect(validateAmount(String(MAX_TRANSACTION_AMOUNT + 1000))).toBe(
      "That amount is too large. Check the digits and try again."
    );
  });

  it("accepts only plain digits, not 1e5 or 0x10", () => {
    const message = "Enter the amount using digits only, for example 1250.50.";

    expect(validateAmount("1e5")).toBe(message);
    expect(validateAmount("0x10")).toBe(message);
    expect(validateAmount("1_000")).not.toBe("");
    expect(validateAmount(" 12 ")).toBe(message);
    expect(validateAmount("12.")).toBe("");
    expect(validateAmount(".5")).toBe("");
    expect(validateAmount("1250.50")).toBe("");
  });

  it("rounds the amount the same way Save does", () => {
    // Save stores round2(Number(value)); validation must judge that same number.
    for (const text of ["1.005", "1.015", "2.675", "0.285", "10.075", "0.005"]) {
      const saved = round2(Number(text));

      expect(saved).toBeGreaterThan(0);
      expect(validateAmount(text)).toBe("");
    }

    // 1.005 is stored as 1.01, not 1.00.
    expect(round2(1.005)).toBe(1.01);
  });

  it("checks category and dates", () => {
    expect(validateCategory(true)).toBe("");
    expect(validateCategory(false)).toBe("Choose a category for this transaction.");
    expect(validateDate("2026-12-05")).toBe("");
    expect(validateDate("")).toBe("Enter a valid date.");
    expect(validateOptionalDate("")).toBe("");
    expect(validateOptionalDate("2026-12-05")).toBe("");
    expect(validateOptionalDate("2026-02-31")).toBe(
      "The event attended date is not valid."
    );
  });

  it("drops empty messages", () => {
    expect(onlyErrors({ amount: "", title: "x" })).toEqual({ title: "x" });
  });
});
