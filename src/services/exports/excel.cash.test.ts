import { describe, expect, it } from "vitest";
import type { CashDistribution } from "../../types";
import { cashDistributionSheets } from "./excel";

const payment = (id: string, amount: number) => ({
  id,
  amount,
  paidDate: "2026-12-01"
});

const events = [
  {
    id: "e1",
    eventName: "Wedding",
    category: "Marriage",
    eventAttendedDate: "2026-12-01",
    members: [
      {
        id: "m1",
        teamMemberId: "t1",
        memberName: "Anu",
        allocatedAmount: 0.3,
        payments: [payment("p1", 0.1), payment("p2", 0.2)]
      },
      {
        id: "m2",
        teamMemberId: "t2",
        memberName: "Bala",
        allocatedAmount: 1000,
        payments: [payment("p3", 1200)]
      },
      { id: "m3", teamMemberId: "t3", memberName: "Chitra", allocatedAmount: 500.55 }
    ]
  }
] as unknown as CashDistribution[];

const sheets = cashDistributionSheets(events, "All");
const rows = (name: string) => sheets.find(sheet => sheet.name === name)!.rows;

describe("cash distribution Excel totals", () => {
  it("totals the summary, without an overpayment cancelling another's balance", () => {
    expect(rows("Summary")[0].slice(2)).toEqual([1, 1500.85, 1200.3, 500.55, 79.97]);
  });

  it("totals each event", () => {
    expect(rows("Events")[0].slice(9, 13)).toEqual([
      1500.85,
      1200.3,
      500.55,
      "Partially paid"
    ]);
  });

  it("totals each member", () => {
    expect(rows("Event Members").map(row => row.slice(3))).toEqual([
      ["Anu", 0.3, 0.3, 0, "Paid"],
      ["Bala", 1000, 1200, 0, "Paid"],
      ["Chitra", 500.55, 0, 500.55, "Unpaid"]
    ]);
  });
});
