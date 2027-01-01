import { describe, expect, it } from "vitest";
import type { AppData, CashDistribution } from "../../types";
import { waitingEventIds } from "../cash/myBills";
import { walletDue, walletLeft, walletTransaction } from "../cash/walletPayment";
import { deleteTransactionEntry, receivePayment } from "../pending/pendingActions";
import { addWalletEntries, changeDistributions } from "./ledgerChanges";

const event: CashDistribution = {
  id: "e1",
  eventName: "Wedding",
  eventAttendedDate: "2026-12-01",
  clientName: "Ravi",
  members: [
    {
      id: "m1",
      teamMemberId: "t1",
      memberName: "Arun",
      allocatedAmount: 500,
      payments: [{ id: "p1", amount: 500, paidDate: "2026-12-02", createdAt: 1 }]
    }
  ],
  createdAt: 1,
  updatedAt: 1
};

const empty: AppData = {
  transactions: [],
  pendingPayments: [],
  categories: [],
  accounts: [],
  budgets: [],
  cashDistributions: [event]
};

const entry = (type: "expense" | "income", amount: number, id: string) =>
  walletTransaction({
    type,
    event,
    memberName: "Arun",
    paymentId: "p1",
    amount,
    date: "2026-12-02",
    now: 1,
    id
  });

const save = (data: AppData, item: ReturnType<typeof entry>) =>
  addWalletEntries(data, [item], undefined, 1, () => `c-${item.id}`);

const paid = () => save(empty, entry("expense", 500, "x1"));
const left = (data: AppData) => walletLeft("p1", 500, data.transactions);

describe("wallet payment in Pending", () => {
  it("adds one pending payment, not linked as event revenue", () => {
    const data = save(paid(), entry("expense", 500, "x2"));

    expect(data.pendingPayments).toHaveLength(1);
    expect(data.pendingPayments[0]).toMatchObject({
      customerName: "Ravi",
      expectedAmount: 500,
      walletPaymentId: "p1"
    });
    expect(data.pendingPayments[0].distributionId).toBeUndefined();
  });

  it("received on the event card updates Pending", () => {
    const data = save(paid(), entry("income", 200, "i1"));

    expect(data.pendingPayments[0].receipts.map(r => r.amount)).toEqual([200]);
    expect(left(data)).toBe(300);
    expect(
      deleteTransactionEntry(data, "i1", 2)!.data.pendingPayments[0].receipts
    ).toEqual([]);
  });

  it("received in Pending updates the event card", () => {
    const data = receivePayment(
      paid(),
      "wallet_p1",
      { id: "r1", amount: 500, receivedDate: "2026-12-03", method: "" },
      undefined,
      { now: 99999, today: "2026-12-03", newId: () => "i2" }
    );

    expect(left(data)).toBe(0);
  });

  it("goes away with the payment or its expense", () => {
    const removed = changeDistributions(paid(), [
      { ...event, members: [{ ...event.members[0], payments: [] }] }
    ]);

    expect(removed.pendingPayments).toEqual([]);
    expect(removed.deletedTransactionIds).toContain("wallet_p1");
    expect(deleteTransactionEntry(paid(), "x1", 2)!.data.pendingPayments).toEqual([]);
  });
});

describe("cancelled wallet entry", () => {
  const cancelled = () => {
    const data = save(paid(), entry("income", 200, "i1"));
    return {
      ...data,
      pendingPayments: data.pendingPayments.map(item => ({
        ...item,
        status: "cancelled" as const
      }))
    };
  };

  it("is no longer 'to receive' on the event card or in My Bills", () => {
    const data = cancelled();

    expect(walletDue(event, data.transactions, data.pendingPayments)).toEqual([]);
    expect(waitingEventIds([event], data.transactions, data.pendingPayments).size).toBe(
      0
    );
    // The money records are untouched.
    expect(left(data)).toBe(300);
  });

  it("leaves a wallet payment with an open or no entry still due", () => {
    const data = paid();

    expect(walletDue(event, data.transactions, data.pendingPayments)[0].left).toBe(500);
    expect(walletDue(event, data.transactions, [])[0].left).toBe(500);
  });
});
