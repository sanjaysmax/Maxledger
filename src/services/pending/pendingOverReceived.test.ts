import { describe, expect, it } from "vitest";
import type { AppData, PendingPayment } from "../../types";
import { mergeData } from "../data/dataMerge";
import { overReceivedAmount } from "./pendingMath";

function payment(
  expectedAmount: number,
  receipts: [string, number][],
  updatedAt = 1
): PendingPayment {
  return {
    id: "p1",
    customerName: "Asha",
    expectedAmount,
    status: "pending",
    createdAt: 1,
    updatedAt,
    receipts: receipts.map(([id, amount]) => ({
      id,
      amount,
      receivedDate: "2026-12-20",
      method: "Cash"
    }))
  } as PendingPayment;
}

const ledger = (item: PendingPayment): AppData => ({
  transactions: [],
  pendingPayments: [item],
  categories: [],
  accounts: [],
  budgets: []
});

describe("overReceivedAmount", () => {
  it("reports the excess when two phones each recorded a receipt", () => {
    const merged = mergeData(
      ledger(payment(800, [["r1", 500]], 2)),
      ledger(payment(800, [["r2", 500]], 3))
    );
    const [result] = merged.pendingPayments;

    expect(result.receipts).toHaveLength(2);
    expect(overReceivedAmount(result)).toBe(200);
  });

  it("is zero when nothing, part or exactly the expected amount was received", () => {
    expect(overReceivedAmount(payment(800, []))).toBe(0);
    expect(overReceivedAmount(payment(800, [["r1", 500]]))).toBe(0);
    expect(
      overReceivedAmount(
        payment(0.3, [
          ["r1", 0.1],
          ["r2", 0.2]
        ])
      )
    ).toBe(0);
  });

  it("is exact to the paisa", () => {
    expect(
      overReceivedAmount(
        payment(100, [
          ["r1", 100],
          ["r2", 0.01]
        ])
      )
    ).toBe(0.01);
  });
});
