import { describe, expect, it } from "vitest";
import { upcomingEntries } from "./recurringView";
import type { RecurringEntry } from "../../types";

const entry = (over: Partial<RecurringEntry> = {}): RecurringEntry => ({
  id: "r1",
  name: "Rent",
  type: "expense",
  amount: 10000,
  category: "Rent",
  frequency: "monthly",
  startDate: "2026-01-01",
  mode: "manual",
  status: "active",
  nextDueDate: "2026-12-25",
  createdAt: 1,
  updatedAt: 1,
  ...over
});

const none = new Set<string>();

describe("upcomingEntries", () => {
  it("lists active entries due within the window, soonest first", () => {
    const list = upcomingEntries(
      [
        entry({ id: "late", nextDueDate: "2027-01-10" }),
        entry({ id: "soon", nextDueDate: "2026-12-22" }),
        entry({ id: "far", nextDueDate: "2027-03-01" })
      ],
      "2026-12-21",
      30,
      5,
      none
    );

    expect(list.map(item => item.id)).toEqual(["soon", "late"]);
  });

  it("includes the last day of the window and drops the day after", () => {
    const list = upcomingEntries(
      [
        entry({ id: "edge", nextDueDate: "2027-01-20" }),
        entry({ id: "past", nextDueDate: "2027-01-21" })
      ],
      "2026-12-21",
      30,
      5,
      none
    );

    expect(list.map(item => item.id)).toEqual(["edge"]);
  });

  it("leaves out entries already shown under Waiting for you", () => {
    const list = upcomingEntries(
      [
        entry({ id: "waiting", nextDueDate: "2026-12-01" }),
        entry({ id: "ahead", nextDueDate: "2026-12-28" })
      ],
      "2026-12-21",
      30,
      5,
      new Set(["waiting"])
    );

    expect(list.map(item => item.id)).toEqual(["ahead"]);
  });

  it("keeps an overdue entry that is not waiting for confirmation", () => {
    const list = upcomingEntries(
      [entry({ id: "overdue", nextDueDate: "2026-12-10" })],
      "2026-12-21",
      30,
      5,
      none
    );

    expect(list.map(item => item.id)).toEqual(["overdue"]);
  });

  it("skips paused, completed and dateless entries and caps the list", () => {
    const many = Array.from({ length: 7 }, (_, index) =>
      entry({
        id: `a${index}`,
        nextDueDate: `2026-12-${String(22 + index).padStart(2, "0")}`
      })
    );
    const list = upcomingEntries(
      [
        entry({ id: "paused", status: "paused" }),
        entry({ id: "done", status: "completed", nextDueDate: "" }),
        entry({ id: "empty", nextDueDate: "" }),
        ...many
      ],
      "2026-12-21",
      30,
      5,
      none
    );

    expect(list.map(item => item.id)).toEqual(["a0", "a1", "a2", "a3", "a4"]);
  });
});
