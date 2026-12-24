import { describe, expect, it } from "vitest";
import type { PendingPayment } from "../../types";
import {
  DEFAULT_PREFERENCES,
  normalizePreferences,
  pendingAmount
} from "./dashboardPreferences";

function payment(expectedAmount: number, received: number[]): PendingPayment {
  return {
    expectedAmount,
    receipts: received.map((amount, index) => ({
      id: `r${index}`,
      amount,
      receivedDate: "2026-12-01",
      method: "UPI"
    }))
  } as unknown as PendingPayment;
}

describe("pendingAmount", () => {
  it("is the expected amount minus receipts", () => {
    expect(pendingAmount(payment(1000, [250, 250]))).toBe(500);
  });

  it("is exact in paise", () => {
    expect(pendingAmount(payment(0.3, [0.1, 0.1]))).toBe(0.1);
  });

  it("never goes below zero when overpaid", () => {
    expect(pendingAmount(payment(100, [150]))).toBe(0);
  });
});

describe("normalizePreferences", () => {
  it("returns the defaults for missing or junk input", () => {
    expect(normalizePreferences(undefined)).toEqual(DEFAULT_PREFERENCES);
    expect(normalizePreferences("nope")).toEqual(DEFAULT_PREFERENCES);
    expect(normalizePreferences(null)).toEqual(DEFAULT_PREFERENCES);
  });

  it("keeps a valid saved order and adds any widget that is missing", () => {
    expect(normalizePreferences({ order: ["pending"] }).order).toEqual([
      "pending",
      "balance",
      "recent"
    ]);
  });

  it("drops unknown ids and duplicates from the order", () => {
    expect(
      normalizePreferences({ order: ["recent", "ghost", "recent", "balance"] }).order
    ).toEqual(["recent", "balance", "pending"]);
  });

  it("reads saved visibility and sizes, ignoring invalid values", () => {
    const result = normalizePreferences({
      visible: { recent: false, balance: "yes" },
      sizes: { balance: "expanded", pending: "huge" }
    });

    expect(result.visible).toEqual({ balance: true, recent: false, pending: true });
    expect(result.sizes).toEqual({
      balance: "expanded",
      recent: "expanded",
      pending: "compact"
    });
  });

  it("does not change the shared defaults", () => {
    normalizePreferences({ visible: { recent: false } });
    expect(DEFAULT_PREFERENCES.visible.recent).toBe(true);
  });
});
