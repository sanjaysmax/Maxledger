import { describe, expect, it } from "vitest";
import type { AppData, Transaction } from "../../types";
import { DELETED_ID_KEEP_MS } from "./deletedIds";
import { DEFAULT_CATEGORIES, mergeData, settleDeletedIds } from "./dataMerge";

const NOW = 1_800_000_000_000;
const DAY = 24 * 60 * 60 * 1000;

function data(overrides: Partial<AppData> = {}): AppData {
  return {
    transactions: [],
    pendingPayments: [],
    categories: [...DEFAULT_CATEGORIES],
    accounts: [],
    budgets: [],
    teamMembers: [],
    cashDistributions: [],
    deletedTransactionIds: [],
    ...overrides
  };
}

describe("settleDeletedIds", () => {
  it("dates an id that has no date yet, and keeps it", () => {
    const next = settleDeletedIds(data({ deletedTransactionIds: ["t1"] }), NOW);

    expect(next.deletedTransactionIds).toEqual(["t1"]);
    expect(next.deletedAt).toEqual({ t1: NOW });
  });

  it("drops an id deleted more than a year ago, and keeps a newer one", () => {
    const next = settleDeletedIds(
      data({
        deletedTransactionIds: ["old", "recent"],
        deletedAt: {
          old: NOW - DELETED_ID_KEEP_MS - DAY,
          recent: NOW - DELETED_ID_KEEP_MS + DAY
        }
      }),
      NOW
    );

    expect(next.deletedTransactionIds).toEqual(["recent"]);
    expect(Object.keys(next.deletedAt || {})).toEqual(["recent"]);
  });

  it("never drops a starter category or an event category", () => {
    const starter = DEFAULT_CATEGORIES[0].id;
    const old = NOW - 3 * DELETED_ID_KEEP_MS;

    const next = settleDeletedIds(
      data({
        deletedTransactionIds: [starter, "event-category-weddings", "plain"],
        deletedAt: { [starter]: old, "event-category-weddings": old, plain: old }
      }),
      NOW
    );

    expect(next.deletedTransactionIds).toEqual([starter, "event-category-weddings"]);
  });

  it("treats a date ahead of this phone's clock as now", () => {
    const next = settleDeletedIds(
      data({ deletedTransactionIds: ["t1"], deletedAt: { t1: NOW + 400 * DAY } }),
      NOW
    );

    expect(next.deletedAt).toEqual({ t1: NOW });
  });

  it("forgets the date of an id that is no longer on the list (undo)", () => {
    const next = settleDeletedIds(
      data({ deletedTransactionIds: [], deletedAt: { gone: NOW - DAY } }),
      NOW
    );

    expect(next.deletedAt).toEqual({});
  });

  it("returns the same object when nothing changes", () => {
    const start = data({
      deletedTransactionIds: ["t1"],
      deletedAt: { t1: NOW - DAY }
    });

    expect(settleDeletedIds(start, NOW)).toBe(start);
  });
});

describe("mergeData with deleted ids", () => {
  const tx = (id: string): Transaction => ({
    id,
    title: id,
    amount: 10,
    category: "Food",
    type: "expense",
    date: "2026-01-01",
    createdAt: 1,
    updatedAt: 1
  });

  it("keeps the earlier delete date when both copies know it", () => {
    const merged = mergeData(
      data({ deletedTransactionIds: ["t1"], deletedAt: { t1: NOW - 5 * DAY } }),
      data({ deletedTransactionIds: ["t1"], deletedAt: { t1: NOW - 9 * DAY } }),
      NOW
    );

    expect(merged.deletedAt).toEqual({ t1: NOW - 9 * DAY });
  });

  it("still removes the record in the merge that lets its old id go", () => {
    const old = NOW - DELETED_ID_KEEP_MS - DAY;

    const merged = mergeData(
      data({ deletedTransactionIds: ["t1"], deletedAt: { t1: old } }),
      data({ transactions: [tx("t1")] }),
      NOW
    );

    expect(merged.transactions).toEqual([]);
    expect(merged.deletedTransactionIds).toEqual([]);
  });
});
