import { describe, expect, it } from "vitest";
import type { AppData, PaymentReceipt, PendingPayment, Transaction } from "../../types";
import {
  deletePendingPaymentEntry,
  deleteTransactionEntry,
  receivePayment,
  type ReceiveContext
} from "./pendingActions";

const NOW = 1_800_000_000_000;

const context = (overrides: Partial<ReceiveContext> = {}): ReceiveContext => ({
  now: NOW,
  today: "2026-11-10",
  newId: () => "new-income-id",
  ...overrides
});

function payment(overrides: Partial<PendingPayment> = {}): PendingPayment {
  return {
    id: "p1",
    customerName: "Asha",
    expectedAmount: 1000,
    expectedDate: "2026-11-20",
    status: "pending",
    receipts: [],
    createdAt: 1,
    updatedAt: 1,
    ...overrides
  };
}

function receipt(overrides: Partial<PaymentReceipt> = {}): PaymentReceipt {
  return {
    id: "r1",
    amount: 400,
    receivedDate: "2026-11-09",
    method: "UPI",
    ...overrides
  };
}

function income(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: "t1",
    title: "Income",
    amount: 50,
    category: "Salary",
    type: "income",
    date: "2026-11-01",
    createdAt: 1,
    updatedAt: 1,
    ...overrides
  };
}

function data(overrides: Partial<AppData> = {}): AppData {
  return {
    transactions: [],
    pendingPayments: [payment()],
    categories: [],
    accounts: [],
    budgets: [],
    teamMembers: [],
    cashDistributions: [],
    deletedTransactionIds: [],
    ...overrides
  };
}

describe("receivePayment", () => {
  it("records the receipt and creates a linked income entry", () => {
    const next = receivePayment(data(), "p1", receipt(), undefined, context());

    expect(next.pendingPayments[0].receipts).toHaveLength(1);
    expect(next.pendingPayments[0].updatedAt).toBe(NOW);
    expect(next.transactions).toHaveLength(1);
    expect(next.transactions[0]).toMatchObject({
      id: "new-income-id",
      type: "income",
      amount: 400,
      date: "2026-11-09",
      paymentDate: "2026-11-09",
      paymentId: "p1",
      receiptId: "r1",
      title: "Payment received - Asha",
      category: "Pending payment"
    });
  });

  it("accepts exactly the amount still owed", () => {
    const next = receivePayment(
      data(),
      "p1",
      receipt({ amount: 1000 }),
      undefined,
      context()
    );

    expect(next.transactions).toHaveLength(1);
  });

  it("handles paise exactly (0.1 then 0.2 against 0.3)", () => {
    const start = data({ pendingPayments: [payment({ expectedAmount: 0.3 })] });

    const first = receivePayment(
      start,
      "p1",
      receipt({ id: "r1", amount: 0.1 }),
      undefined,
      context({ now: NOW, newId: () => "i1" })
    );
    const second = receivePayment(
      first,
      "p1",
      receipt({ id: "r2", amount: 0.2 }),
      undefined,
      context({ now: NOW + 10_000, newId: () => "i2" })
    );

    expect(second.transactions).toHaveLength(2);
    expect(second.pendingPayments[0].receipts).toHaveLength(2);
  });

  it("refuses more than is still owed", () => {
    const start = data({
      pendingPayments: [payment({ receipts: [receipt({ id: "old", amount: 700 })] })]
    });

    const next = receivePayment(
      start,
      "p1",
      receipt({ id: "r2", amount: 300.01 }),
      undefined,
      context()
    );

    expect(next).toBe(start);
  });

  it.each([
    ["a missing payment", "nope", receipt()],
    ["a receipt id already applied", "p1", receipt({ id: "dup" })],
    ["a zero amount", "p1", receipt({ amount: 0 })],
    ["a negative amount", "p1", receipt({ amount: -5 })],
    ["an amount that is not a number", "p1", receipt({ amount: Number.NaN })],
    ["a date that is not a real day", "p1", receipt({ receivedDate: "2026-02-31" })],
    ["a date in the future", "p1", receipt({ receivedDate: "2026-11-11" })]
  ])("refuses %s and changes nothing", (_name, id, bad) => {
    const start = data({
      pendingPayments: [payment({ receipts: [receipt({ id: "dup", amount: 1 })] })]
    });

    expect(receivePayment(start, id, bad, undefined, context())).toBe(start);
  });

  it("refuses money for a cancelled payment", () => {
    const start = data({ pendingPayments: [payment({ status: "cancelled" })] });

    expect(receivePayment(start, "p1", receipt(), undefined, context())).toBe(start);
  });

  it("accepts today's date", () => {
    const next = receivePayment(
      data(),
      "p1",
      receipt({ receivedDate: "2026-11-10" }),
      undefined,
      context()
    );

    expect(next.transactions).toHaveLength(1);
  });

  it("treats an identical entry made moments ago as a double tap", () => {
    const first = receivePayment(data(), "p1", receipt(), undefined, context());

    const again = receivePayment(
      first,
      "p1",
      receipt({ id: "r-second-tap" }),
      undefined,
      context({ now: NOW + 1000, newId: () => "other" })
    );

    expect(again).toBe(first);
  });

  it("allows the same amount again after the double tap window", () => {
    const first = receivePayment(data(), "p1", receipt(), undefined, context());

    const later = receivePayment(
      first,
      "p1",
      receipt({ id: "r-later" }),
      undefined,
      context({ now: NOW + 3000, newId: () => "other" })
    );

    expect(later.transactions).toHaveLength(2);
  });

  it("files the income under the chosen category, then the payment's, then the default", () => {
    const chosen = receivePayment(
      data({ pendingPayments: [payment({ category: "Events" })] }),
      "p1",
      receipt(),
      "  Wedding  ",
      context()
    );
    const fromPayment = receivePayment(
      data({ pendingPayments: [payment({ category: "Events" })] }),
      "p1",
      receipt(),
      "   ",
      context()
    );

    expect(chosen.transactions[0].category).toBe("Wedding");
    expect(fromPayment.transactions[0].category).toBe("Events");
  });

  it("does not change the data it was given", () => {
    const start = data();
    const snapshot = JSON.stringify(start);

    receivePayment(start, "p1", receipt(), undefined, context());

    expect(JSON.stringify(start)).toBe(snapshot);
  });
});

describe("deleteTransactionEntry", () => {
  it("returns null when the transaction does not exist", () => {
    expect(deleteTransactionEntry(data(), "missing", NOW)).toBeNull();
  });

  it("deletes a plain transaction and remembers its id", () => {
    const start = data({ transactions: [income()] });
    const result = deleteTransactionEntry(start, "t1", NOW);

    expect(result?.label).toBe("Transaction deleted");
    expect(result?.data.transactions).toEqual([]);
    expect(result?.data.deletedTransactionIds).toEqual(["t1"]);
    expect(result?.data.pendingPayments).toBe(start.pendingPayments);
  });

  it("removes the receipt from the payment when a payment's income is deleted", () => {
    const start = data({
      pendingPayments: [
        payment({
          receipts: [receipt({ id: "r1" }), receipt({ id: "r2", amount: 100 })]
        })
      ],
      transactions: [income({ id: "t1", paymentId: "p1", receiptId: "r1" })]
    });

    const result = deleteTransactionEntry(start, "t1", NOW);

    expect(result?.label).toBe("Payment entry deleted");
    expect(result?.data.pendingPayments[0].receipts.map(r => r.id)).toEqual(["r2"]);
    expect(result?.data.pendingPayments[0].updatedAt).toBe(NOW);
  });

  it("lets the money be received again after the income is deleted", () => {
    const received = receivePayment(
      data(),
      "p1",
      receipt({ amount: 1000 }),
      undefined,
      context()
    );

    const deleted = deleteTransactionEntry(received, "new-income-id", NOW)!.data;

    const again = receivePayment(
      deleted,
      "p1",
      receipt({ id: "r-again", amount: 1000 }),
      undefined,
      context({ now: NOW + 60_000, newId: () => "second" })
    );

    expect(again.transactions.map(t => t.id)).toEqual(["second"]);
  });

  it("does not add the same id to the deleted list twice", () => {
    const start = data({
      transactions: [income()],
      deletedTransactionIds: ["t1"]
    });

    expect(deleteTransactionEntry(start, "t1", NOW)?.data.deletedTransactionIds).toEqual([
      "t1"
    ]);
  });
});

describe("deletePendingPaymentEntry", () => {
  it("returns null when the payment does not exist", () => {
    expect(deletePendingPaymentEntry(data(), "missing")).toBeNull();
  });

  it("deletes the payment and its income entries and remembers every id", () => {
    const start = data({
      pendingPayments: [payment(), payment({ id: "p2" })],
      transactions: [
        income({ id: "t1", paymentId: "p1", receiptId: "r1" }),
        income({ id: "t2", paymentId: "p1", receiptId: "r2" }),
        income({ id: "t3", paymentId: "p2", receiptId: "r3" }),
        income({ id: "t4" })
      ]
    });

    const next = deletePendingPaymentEntry(start, "p1")!;

    expect(next.pendingPayments.map(p => p.id)).toEqual(["p2"]);
    expect(next.transactions.map(t => t.id)).toEqual(["t3", "t4"]);
    expect([...(next.deletedTransactionIds ?? [])].sort()).toEqual(["p1", "t1", "t2"]);
  });
});
