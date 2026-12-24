import { afterEach, describe, expect, it, vi } from "vitest";
import type { Transaction } from "../../types";
import {
  dayLabel,
  filterAndSortTransactions,
  groupTransactionsByDay,
  limitDayGroups,
  type TransactionListOptions
} from "./transactionList";

function tx(id: string, over: Partial<Transaction> = {}): Transaction {
  return {
    id,
    title: `Item ${id}`,
    amount: 100,
    category: "Food",
    type: "expense",
    date: "2026-12-05",
    createdAt: 1,
    ...over
  } as Transaction;
}

const OFF: TransactionListOptions = {
  search: "",
  type: "all",
  category: "all",
  dateFrom: "",
  dateTo: "",
  amountMin: "",
  amountMax: "",
  sortOrder: "newest"
};

const list = [
  tx("a", { title: "Lunch", amount: 250, date: "2026-12-01", createdAt: 1 }),
  tx("b", {
    title: "Salary",
    type: "income",
    category: "Pay",
    amount: 50000,
    date: "2026-12-03",
    createdAt: 2
  }),
  tx("c", {
    title: "Taxi",
    category: "Travel",
    subCategory: "Cab",
    amount: 90.5,
    date: "2026-12-03",
    createdAt: 3
  }),
  tx("d", {
    title: "Rent",
    category: "Home",
    amount: 12000,
    date: "2026-11-30",
    createdAt: 4
  })
];

const ids = (items: Transaction[]) => items.map(item => item.id);

describe("filterAndSortTransactions", () => {
  it("keeps everything when no option is set, newest first", () => {
    expect(ids(filterAndSortTransactions(list, OFF))).toEqual(["c", "b", "a", "d"]);
  });

  it("puts the oldest first, with createdAt as the tie breaker", () => {
    expect(ids(filterAndSortTransactions(list, { ...OFF, sortOrder: "oldest" }))).toEqual(
      ["d", "a", "b", "c"]
    );
  });

  it("filters by type and category", () => {
    expect(ids(filterAndSortTransactions(list, { ...OFF, type: "income" }))).toEqual([
      "b"
    ]);
    expect(ids(filterAndSortTransactions(list, { ...OFF, category: "Home" }))).toEqual([
      "d"
    ]);
  });

  it("searches title, category and sub category, ignoring case and spaces", () => {
    expect(ids(filterAndSortTransactions(list, { ...OFF, search: "  LUNCH " }))).toEqual([
      "a"
    ]);
    expect(ids(filterAndSortTransactions(list, { ...OFF, search: "travel" }))).toEqual([
      "c"
    ]);
    expect(ids(filterAndSortTransactions(list, { ...OFF, search: "cab" }))).toEqual([
      "c"
    ]);
  });

  it("includes both end dates of a range", () => {
    const result = filterAndSortTransactions(list, {
      ...OFF,
      dateFrom: "2026-12-01",
      dateTo: "2026-12-03"
    });

    expect(ids(result)).toEqual(["c", "b", "a"]);
  });

  it("includes both end amounts of a range", () => {
    const result = filterAndSortTransactions(list, {
      ...OFF,
      amountMin: "90.5",
      amountMax: "250"
    });

    expect(ids(result)).toEqual(["c", "a"]);
  });

  it("does not change the list it is given", () => {
    const copy = [...list];

    filterAndSortTransactions(list, OFF);
    expect(list).toEqual(copy);
  });
});

describe("groupTransactionsByDay", () => {
  it("groups neighbours with the same date", () => {
    const sorted = filterAndSortTransactions(list, OFF);
    const groups = groupTransactionsByDay(sorted);

    expect(groups.map(group => group.date)).toEqual([
      "2026-12-03",
      "2026-12-01",
      "2026-11-30"
    ]);
    expect(ids(groups[0].items)).toEqual(["c", "b"]);
  });

  it("returns no groups for an empty list", () => {
    expect(groupTransactionsByDay([])).toEqual([]);
  });
});

describe("dayLabel", () => {
  afterEach(() => vi.useRealTimers());

  it("says Today and Yesterday, and shows other dates in full", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 13, 10, 0, 0));

    expect(dayLabel("2026-12-13")).toBe("Today");
    expect(dayLabel("2026-12-12")).toBe("Yesterday");
    expect(dayLabel("2026-12-01")).toContain("2026");
    expect(dayLabel("2026-12-01")).not.toBe("Today");
  });

  it("copes with a month boundary and a missing date", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 1, 9, 0, 0));

    expect(dayLabel("2026-11-30")).toBe("Yesterday");
    expect(dayLabel("")).toBe("No date");
    expect(dayLabel("soon")).toBe("soon");
  });
});

describe("limitDayGroups", () => {
  const groups = groupTransactionsByDay([
    tx("a", { date: "2026-12-05" }),
    tx("b", { date: "2026-12-05" }),
    tx("c", { date: "2026-12-04" }),
    tx("d", { date: "2026-12-03" }),
    tx("e", { date: "2026-12-03" })
  ]);

  it("keeps everything when the limit is large enough", () => {
    const result = limitDayGroups(groups, 5);

    expect(result.groups).toBe(groups);
    expect(result.shown).toBe(5);
    expect(result.total).toBe(5);
  });

  it("shows the newest rows first and cuts inside a day when needed", () => {
    const result = limitDayGroups(groups, 4);

    expect(result.groups.map(group => group.items.map(item => item.id))).toEqual([
      ["a", "b"],
      ["c"],
      ["d"]
    ]);
    expect(result.shown).toBe(4);
    expect(result.total).toBe(5);
  });

  it("does not change the original groups", () => {
    limitDayGroups(groups, 1);

    expect(groups[0].items).toHaveLength(2);
  });

  it("handles no groups and a limit of zero", () => {
    expect(limitDayGroups([], 200)).toEqual({ groups: [], shown: 0, total: 0 });
    expect(limitDayGroups(groups, 0).groups).toEqual([]);
  });
});
