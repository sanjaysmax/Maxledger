// @vitest-environment jsdom
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { renderHook, unmountAll } from "../../testing/render";
import type { CashDistribution } from "../../types";
import { useCashEventFilters } from "./useCashEventFilters";

afterEach(unmountAll);

const event = (
  id: string,
  date: string,
  allocated: number,
  paid: number
): CashDistribution => ({
  id,
  eventName: id,
  eventAttendedDate: date,
  createdAt: 1,
  updatedAt: 1,
  members: [
    {
      id: `${id}-m`,
      teamMemberId: "a",
      memberName: "Asha",
      allocatedAmount: allocated,
      payments: paid
        ? [{ id: `${id}-p`, amount: paid, paidDate: date, createdAt: 1 }]
        : []
    }
  ]
});

const events = [
  event("settled", "2026-03-01", 100, 100),
  event("part", "2026-02-01", 500, 100),
  event("open", "2026-01-01", 200, 0)
];

const setup = () =>
  renderHook(() =>
    useCashEventFilters({
      distributions: events,
      teamMembers: [],
      transactions: [],
      pendingPayments: []
    })
  );

describe("useCashEventFilters", () => {
  it("filters by payment status", () => {
    const hook = setup();

    act(() => hook.current.set("payment", "partial"));

    expect(hook.current.sortedEvents.map(item => item.id)).toEqual(["part"]);
  });

  it("sorts the most pending first", () => {
    const hook = setup();

    act(() => hook.current.set("sort", "pending"));

    expect(hook.current.sortedEvents.map(item => item.id)).toEqual([
      "part",
      "open",
      "settled"
    ]);
  });

  it("lists active filters and clears them all", () => {
    const hook = setup();

    act(() => hook.current.set("search", "open"));
    act(() => hook.current.set("date", "2026-01-01"));
    expect(hook.current.activeFilters.map(item => item.key)).toEqual(["search", "date"]);

    act(() => hook.current.clearAllFilters());
    expect(hook.current.sortedEvents).toHaveLength(3);
    expect(hook.current.activeFilters).toEqual([]);
  });
});
