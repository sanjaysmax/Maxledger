import { describe, expect, it } from "vitest";
import { addWalletEntries, changeDistributions } from "../data/ledgerChanges";
import { walletDue, walletTransaction } from "./walletPayment";
import type { AppData, CashDistribution } from "../../types";

const event: CashDistribution = {
  id: "e",
  eventName: "Wedding",
  eventAttendedDate: "2026-12-01",
  createdAt: 1,
  updatedAt: 1,
  members: [
    {
      id: "m",
      teamMemberId: "t",
      memberName: "Ravi",
      allocatedAmount: 1000,
      payments: [{ id: "p", amount: 1000, paidDate: "2026-12-02", createdAt: 1 }]
    }
  ]
};

const entry = (type: "expense" | "income", amount: number, id: string) =>
  walletTransaction({
    type,
    event,
    memberName: "Ravi",
    paymentId: "p",
    amount,
    date: "2026-12-03",
    now: 1,
    id
  });

const empty = {
  transactions: [],
  categories: [],
  pendingPayments: [],
  cashDistributions: [],
  deletedTransactionIds: []
} as unknown as AppData;

const add = (data: AppData, ...args: Parameters<typeof entry>) =>
  addWalletEntries(data, [entry(...args)], undefined, 1, () => `c-${args[2]}`);

describe("payment from my wallet", () => {
  const paid = addWalletEntries(
    empty,
    [entry("expense", 1000, "x")],
    [event],
    1,
    () => "c"
  );

  it("stays to be received until all parts are back", () => {
    expect(walletDue(event, paid.transactions, [])[0].left).toBe(1000);

    const part = add(paid, "income", 400, "i1");
    expect(walletDue(event, part.transactions, [])[0].left).toBe(600);

    const full = add(part, "income", 600, "i2");
    expect(walletDue(event, full.transactions, [])).toEqual([]);
  });

  it("never takes back more than was paid", () => {
    const full = add(paid, "income", 1000, "i1");
    expect(add(full, "income", 1000, "i2").transactions).toHaveLength(2);
  });

  it("removes the wallet entries with a deleted payment, not with a deleted event", () => {
    const noPayment = { ...event, members: [{ ...event.members[0], payments: [] }] };

    expect(changeDistributions(paid, [noPayment]).transactions).toEqual([]);
    expect(changeDistributions(paid, []).transactions).toHaveLength(1);
  });
});
