import { describe, expect, it } from "vitest";
import type { CashDistribution } from "../../types";
import { compareByExpectedDate } from "./distributionMath";

function event(
  id: string,
  eventAttendedDate: string,
  paid: number,
  expectedPaymentDate?: string
): CashDistribution {
  return {
    id,
    eventName: id,
    eventAttendedDate,
    expectedPaymentDate,
    members: [
      {
        id: `${id}-m`,
        teamMemberId: "t1",
        memberName: "A",
        allocatedAmount: 100,
        payments:
          paid > 0
            ? [{ id: `${id}-p`, amount: paid, paidDate: eventAttendedDate, createdAt: 1 }]
            : []
      }
    ],
    createdAt: 1,
    updatedAt: 1
  };
}

describe("compareByExpectedDate", () => {
  it("puts the nearest expected date first, then undated, then fully paid", () => {
    const list = [
      event("paid", "2026-12-01", 100, "2026-12-02"),
      event("undated", "2026-12-05", 0),
      event("later", "2026-11-01", 0, "2026-12-20"),
      event("sooner", "2026-10-01", 50, "2026-12-10")
    ];

    expect([...list].sort(compareByExpectedDate).map(e => e.id)).toEqual([
      "sooner",
      "later",
      "undated",
      "paid"
    ]);
  });

  it("breaks ties on the same expected date by newest event", () => {
    const list = [
      event("old", "2026-10-01", 0, "2026-12-10"),
      event("new", "2026-11-01", 0, "2026-12-10")
    ];

    expect([...list].sort(compareByExpectedDate).map(e => e.id)).toEqual(["new", "old"]);
  });
});
