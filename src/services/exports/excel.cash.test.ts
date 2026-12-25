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

describe("an overpayment in the grouped Excel totals", () => {
  // Bala is overpaid by 200 at one event and is still owed 300 at another.
  // Chitra is still owed 500, in the same category as the overpayment.
  const event = (id: string, category: string, members: unknown[]) => ({
    id,
    eventName: id,
    category,
    eventAttendedDate: "2026-12-01",
    members
  });
  const person = (teamMemberId: string, allocatedAmount: number, paid: number) => ({
    id: `${teamMemberId}-${allocatedAmount}`,
    teamMemberId,
    memberName: teamMemberId,
    allocatedAmount,
    payments: paid ? [payment(`${teamMemberId}-${paid}`, paid)] : []
  });
  const grouped = cashDistributionSheets(
    [
      event("e1", "Marriage", [person("Bala", 1000, 1200), person("Chitra", 500, 0)]),
      event("e2", "Birthday", [person("Bala", 300, 0)])
    ] as unknown as CashDistribution[],
    "All"
  );
  const sheet = (name: string) => grouped.find(item => item.name === name)!.rows;

  it("does not reduce what a category still owes", () => {
    expect(sheet("By Category")).toEqual([
      ["Birthday", 1, 300, 0, 300, "Unpaid"],
      ["Marriage", 1, 1500, 1200, 500, "Partially paid"]
    ]);
  });

  it("does not reduce what a person is still owed for another event", () => {
    expect(sheet("By Team Member")).toEqual([
      ["Bala", 2, 1300, 1200, 300, "Partially paid"],
      ["Chitra", 1, 500, 0, 500, "Unpaid"]
    ]);
  });

  it("does not mark an event Paid while someone is still owed", () => {
    const [row] = cashDistributionSheets(
      [
        event("e3", "Marriage", [person("Bala", 1000, 1600), person("Chitra", 500, 0)])
      ] as unknown as CashDistribution[],
      "All"
    ).find(item => item.name === "Events")!.rows;

    expect(row.slice(9, 13)).toEqual([1500, 1600, 500, "Partially paid"]);
  });
});
