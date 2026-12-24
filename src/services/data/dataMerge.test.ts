import { describe, expect, it } from "vitest";
import type {
  AppData,
  Budget,
  Category,
  PaymentReceipt,
  PendingPayment,
  Transaction
} from "../../types";
import {
  DEFAULT_CATEGORIES,
  MAX_CLOCK_AHEAD_MS,
  effectiveTime,
  isValidData,
  mergeData,
  mergePendingPayments,
  mergeRecords,
  mergeWithCloud,
  migrateData,
  nextRestoreEpoch,
  restoreLoser
} from "./dataMerge";

function tx(
  id: string,
  updatedAt: number,
  overrides: Partial<Transaction> = {}
): Transaction {
  return {
    id,
    title: `Transaction ${id}`,
    amount: 100,
    category: "Food",
    type: "expense",
    date: "2026-11-01",
    createdAt: 1,
    updatedAt,
    ...overrides
  };
}

function data(overrides: Partial<AppData> = {}): AppData {
  return {
    transactions: [],
    pendingPayments: [],
    categories: [],
    accounts: [],
    budgets: [],
    teamMembers: [],
    cashDistributions: [],
    deletedTransactionIds: [],
    ...overrides
  };
}

const ids = (items: { id: string }[]) => items.map(item => item.id).sort();

describe("mergeRecords", () => {
  it("keeps records that exist on only one side", () => {
    const merged = mergeRecords([tx("a", 1)], [tx("b", 1)]);

    expect(ids(merged)).toEqual(["a", "b"]);
  });

  it("takes the cloud copy when it is newer", () => {
    const merged = mergeRecords(
      [tx("a", 10, { title: "local" })],
      [tx("a", 20, { title: "cloud" })]
    );

    expect(merged).toHaveLength(1);
    expect(merged[0].title).toBe("cloud");
  });

  it("keeps the local copy when it is newer", () => {
    const merged = mergeRecords(
      [tx("a", 30, { title: "local" })],
      [tx("a", 20, { title: "cloud" })]
    );

    expect(merged[0].title).toBe("local");
  });

  it("picks the same copy on every device when both are equally old", () => {
    const a = tx("a", 20, { title: "one" });
    const b = tx("a", 20, { title: "two" });

    expect(mergeRecords([a], [b])[0].title).toBe(mergeRecords([b], [a])[0].title);
  });

  it("is not affected by key order when both are equally old", () => {
    const a = tx("a", 20, { title: "same" });
    const reordered = Object.fromEntries(Object.entries(a).reverse()) as Transaction;

    expect(mergeRecords([a], [reordered])).toHaveLength(1);
    expect(mergeRecords([reordered], [a])[0].title).toBe("same");
  });

  it("falls back to createdAt when updatedAt is missing", () => {
    const budget = (title: string, createdAt: number): Budget => ({
      id: "b1",
      category: title,
      amount: 10,
      month: "2026-11",
      createdAt
    });

    const merged = mergeRecords([budget("local", 5)], [budget("cloud", 9)]);

    expect(merged[0].category).toBe("cloud");
  });
});

describe("a phone with a wrong clock", () => {
  const NOW = 1_800_000_000_000;
  const DAY = MAX_CLOCK_AHEAD_MS;

  it("counts a far-future time as now, not as a year ahead", () => {
    const merged = mergeRecords(
      [tx("a", NOW - 1000, { title: "good edit" })],
      [tx("a", NOW + 400 * DAY, { title: "wrong clock" })],
      NOW
    );

    // The wrong-clock copy counts as "now", which is still newer than an edit
    // made a second ago, so it can win this once. It cannot keep winning.
    expect(merged[0].title).toBe("wrong clock");
  });

  it("loses to a real edit made after it", () => {
    const wrong = tx("a", NOW + 400 * DAY, { title: "wrong clock" });
    const later = tx("a", NOW + 5, { title: "real later edit" });

    // Counting the wrong copy as 'now' lets a genuine later edit win.
    expect(mergeRecords([wrong], [later], NOW)[0].title).toBe("real later edit");
    expect(mergeRecords([later], [wrong], NOW)[0].title).toBe("real later edit");
  });

  it("still lets a normal small clock difference decide", () => {
    const merged = mergeRecords(
      [tx("a", NOW, { title: "local" })],
      [tx("a", NOW + DAY / 2, { title: "cloud, half a day ahead" })],
      NOW
    );

    expect(merged[0].title).toBe("cloud, half a day ahead");
  });

  it("does not change the saved times", () => {
    const merged = mergeRecords([tx("a", 5)], [tx("a", NOW + 400 * DAY)], NOW);

    expect(merged[0].updatedAt).toBe(NOW + 400 * DAY);
  });

  it("effectiveTime caps only times more than a day ahead", () => {
    expect(effectiveTime({ updatedAt: NOW + DAY }, NOW)).toBe(NOW + DAY);
    expect(effectiveTime({ updatedAt: NOW + DAY + 1 }, NOW)).toBe(NOW);
    expect(effectiveTime({ createdAt: 7 }, NOW)).toBe(7);
    expect(effectiveTime({}, NOW)).toBe(0);
  });
});

describe("mergeData", () => {
  it("combines entries added on two devices", () => {
    const merged = mergeData(
      data({ transactions: [tx("phone", 1)] }),
      data({ transactions: [tx("tablet", 1)] })
    );

    expect(ids(merged.transactions)).toEqual(["phone", "tablet"]);
  });

  it("removes an entry that was deleted on either device", () => {
    const merged = mergeData(
      data({ transactions: [tx("a", 1), tx("b", 1)], deletedTransactionIds: [] }),
      data({ transactions: [tx("a", 1)], deletedTransactionIds: ["b"] })
    );

    expect(ids(merged.transactions)).toEqual(["a"]);
  });

  it("keeps the deleted ids from both sides without duplicates", () => {
    const merged = mergeData(
      data({ deletedTransactionIds: ["x", "y"] }),
      data({ deletedTransactionIds: ["y", "z"] })
    );

    expect([...(merged.deletedTransactionIds || [])].sort()).toEqual(["x", "y", "z"]);
  });

  it("does not bring back a deleted record that the other device still has", () => {
    const merged = mergeData(
      data({ budgets: [], deletedTransactionIds: ["budget-1"] }),
      data({
        budgets: [{ id: "budget-1", category: "Food", amount: 5, month: "2026-11" }]
      })
    );

    expect(merged.budgets).toEqual([]);
  });

  it("merges a newer edit made on the other device", () => {
    const merged = mergeData(
      data({ transactions: [tx("a", 10, { amount: 100 })] }),
      data({ transactions: [tx("a", 50, { amount: 250 })] })
    );

    expect(merged.transactions[0].amount).toBe(250);
  });

  it("lets a restore on the cloud side win outright", () => {
    const merged = mergeData(
      data({ transactions: [tx("old-local", 1)], restoreEpoch: 100 }),
      data({ transactions: [tx("restored", 1)], restoreEpoch: 200 })
    );

    expect(ids(merged.transactions)).toEqual(["restored"]);
  });

  it("lets a restore on this device win outright", () => {
    const merged = mergeData(
      data({ transactions: [tx("restored", 1)], restoreEpoch: 300 }),
      data({ transactions: [tx("stale-cloud", 1)], restoreEpoch: 200 })
    );

    expect(ids(merged.transactions)).toEqual(["restored"]);
    expect(merged.restoreEpoch).toBe(300);
  });

  it("merges normally and keeps the marker when both sides share a restore", () => {
    const merged = mergeData(
      data({ transactions: [tx("a", 1)], restoreEpoch: 200 }),
      data({ transactions: [tx("b", 1)], restoreEpoch: 200 })
    );

    expect(ids(merged.transactions)).toEqual(["a", "b"]);
    expect(merged.restoreEpoch).toBe(200);
  });

  it("treats a missing restore marker as no restore", () => {
    const merged = mergeData(
      data({ transactions: [tx("a", 1)] }),
      data({ transactions: [tx("b", 1)] })
    );

    expect(ids(merged.transactions)).toEqual(["a", "b"]);
    expect(merged.restoreEpoch).toBeUndefined();
  });

  it("uses the dashboard preferences with the newest timestamp", () => {
    const prefs = (updatedAt: number, expanded: boolean) => ({
      order: ["balance", "recent", "pending"] as const,
      visible: { balance: true, recent: true, pending: true },
      sizes: {
        balance: expanded ? ("expanded" as const) : ("compact" as const),
        recent: "compact" as const,
        pending: "compact" as const
      },
      updatedAt
    });

    const merged = mergeData(
      data({
        dashboardPreferences: { ...prefs(10, false), order: [...prefs(10, false).order] }
      }),
      data({
        dashboardPreferences: { ...prefs(20, true), order: [...prefs(20, true).order] }
      })
    );

    expect(merged.dashboardPreferences?.sizes.balance).toBe("expanded");
  });

  it("keeps the preferences from the only side that has them", () => {
    const only = {
      order: ["pending", "balance", "recent"] as ("balance" | "recent" | "pending")[],
      visible: { balance: true, recent: true, pending: true },
      sizes: { balance: "compact", recent: "compact", pending: "compact" } as const,
      updatedAt: 5
    };

    const merged = mergeData(data(), data({ dashboardPreferences: only }));

    expect(merged.dashboardPreferences?.order[0]).toBe("pending");
  });
});

describe("migrateData", () => {
  it("adds the default categories that are missing", () => {
    const migrated = migrateData(data());

    expect(ids(migrated.categories)).toEqual(ids(DEFAULT_CATEGORIES));
  });

  it("does not add a default category twice", () => {
    const custom: Category[] = [DEFAULT_CATEGORIES[0]];
    const migrated = migrateData(data({ categories: custom }));

    const salary = migrated.categories.filter(
      item => item.id === DEFAULT_CATEGORIES[0].id
    );
    expect(salary).toHaveLength(1);
  });

  it("does not re-add a default category the user deleted", () => {
    const migrated = migrateData(data({ deletedTransactionIds: ["expense-food"] }));

    expect(migrated.categories.some(item => item.id === "expense-food")).toBe(false);
  });

  it("fills in lists that older data does not have", () => {
    // Data saved by an older version of the app has no budgets, team members etc.
    const old = {
      transactions: [],
      pendingPayments: [],
      categories: [],
      accounts: []
    } as unknown as AppData;

    const migrated = migrateData(old);

    expect(migrated.budgets).toEqual([]);
    expect(migrated.teamMembers).toEqual([]);
    expect(migrated.cashDistributions).toEqual([]);
    expect(migrated.deletedTransactionIds).toEqual([]);
  });

  it("does not bring back a default category that was deleted during a merge", () => {
    const merged = mergeData(
      data({ deletedTransactionIds: ["expense-bills"] }),
      data({
        categories: [DEFAULT_CATEGORIES.find(item => item.id === "expense-bills")!]
      })
    );

    expect(merged.categories.some(item => item.id === "expense-bills")).toBe(false);
  });
});

describe("isValidData and mergeWithCloud", () => {
  it("accepts data with the four required lists", () => {
    expect(isValidData(data())).toBe(true);
  });

  it("rejects missing lists, null and non-objects", () => {
    expect(isValidData(null)).toBe(false);
    expect(isValidData("text")).toBe(false);
    expect(isValidData({ transactions: [] })).toBe(false);
  });

  it("returns the local data unchanged when the cloud copy is not valid", () => {
    const local = data({ transactions: [tx("a", 1)] });

    expect(mergeWithCloud(local, { broken: true })).toBe(local);
    expect(mergeWithCloud(local, undefined)).toBe(local);
  });

  it("merges when the cloud copy is valid", () => {
    const merged = mergeWithCloud(
      data({ transactions: [tx("a", 1)] }),
      data({ transactions: [tx("b", 1)] })
    );

    expect(ids(merged.transactions)).toEqual(["a", "b"]);
  });
});

function receipt(id: string, amount: number, receivedDate: string): PaymentReceipt {
  return { id, amount, receivedDate, method: "Cash" };
}

function pending(
  id: string,
  updatedAt: number,
  receipts: PaymentReceipt[] = [],
  overrides: Partial<PendingPayment> = {}
): PendingPayment {
  return {
    id,
    customerName: `Customer ${id}`,
    expectedAmount: 1000,
    expectedDate: "2026-12-01",
    status: "pending",
    receipts,
    createdAt: 1,
    updatedAt,
    ...overrides
  };
}

const total = (payment: PendingPayment) =>
  payment.receipts.reduce((sum, item) => sum + item.amount, 0);

describe("mergePendingPayments", () => {
  it("keeps a receipt recorded on each device when both save the same payment", () => {
    const merged = mergePendingPayments(
      [pending("p1", 10, [receipt("r-a", 300, "2026-11-05")])],
      [pending("p1", 20, [receipt("r-b", 200, "2026-11-06")])]
    );

    expect(merged).toHaveLength(1);
    expect(ids(merged[0].receipts)).toEqual(["r-a", "r-b"]);
    expect(total(merged[0])).toBe(500);
  });

  it("does not depend on which device is the local one", () => {
    const a = pending("p1", 10, [receipt("r-a", 300, "2026-11-05")]);
    const b = pending("p1", 20, [receipt("r-b", 200, "2026-11-06")]);

    expect(total(mergePendingPayments([a], [b])[0])).toBe(500);
    expect(total(mergePendingPayments([b], [a])[0])).toBe(500);
  });

  it("counts a receipt that exists on both sides only once", () => {
    const shared = receipt("r-1", 400, "2026-11-05");
    const merged = mergePendingPayments(
      [pending("p1", 10, [shared])],
      [pending("p1", 20, [shared])]
    );

    expect(merged[0].receipts).toHaveLength(1);
    expect(total(merged[0])).toBe(400);
  });

  it("keeps two separate receipts of the same amount that have different ids", () => {
    const merged = mergePendingPayments(
      [pending("p1", 10, [receipt("r-a", 250, "2026-11-05")])],
      [pending("p1", 20, [receipt("r-b", 250, "2026-11-05")])]
    );

    expect(total(merged[0])).toBe(500);
  });

  it("takes the payment's own fields from the newer copy", () => {
    const merged = mergePendingPayments(
      [pending("p1", 10, [], { customerName: "Old name", expectedAmount: 800 })],
      [pending("p1", 20, [], { customerName: "New name", expectedAmount: 900 })]
    );

    expect(merged[0].customerName).toBe("New name");
    expect(merged[0].expectedAmount).toBe(900);
  });

  it("keeps a cancellation from the newer copy and still keeps both receipts", () => {
    const merged = mergePendingPayments(
      [pending("p1", 10, [receipt("r-a", 300, "2026-11-05")])],
      [pending("p1", 20, [receipt("r-b", 200, "2026-11-06")], { status: "cancelled" })]
    );

    expect(merged[0].status).toBe("cancelled");
    expect(total(merged[0])).toBe(500);
  });

  it("lists receipts oldest first on every device", () => {
    const merged = mergePendingPayments(
      [pending("p1", 10, [receipt("late", 1, "2026-11-20")])],
      [pending("p1", 20, [receipt("early", 1, "2026-11-02")])]
    );

    expect(merged[0].receipts.map(item => item.id)).toEqual(["early", "late"]);
  });

  it("uses the newest update time for the merged payment", () => {
    const merged = mergePendingPayments(
      [pending("p1", 50, [receipt("r-a", 1, "2026-11-05")])],
      [pending("p1", 20, [receipt("r-b", 1, "2026-11-06")])]
    );

    expect(merged[0].updatedAt).toBe(50);
  });

  it("returns payments that exist on only one side unchanged", () => {
    const only = pending("p1", 10, [receipt("r-a", 300, "2026-11-05")]);
    const merged = mergePendingPayments([only], []);

    expect(merged).toHaveLength(1);
    expect(total(merged[0])).toBe(300);
    expect(ids(mergePendingPayments([], [only]))).toEqual(["p1"]);
  });

  it("drops receipts that were removed so a stale device cannot bring them back", () => {
    const merged = mergePendingPayments(
      [pending("p1", 30, [receipt("keep", 100, "2026-11-05")])],
      [
        pending("p1", 10, [
          receipt("keep", 100, "2026-11-05"),
          receipt("gone", 700, "2026-11-06")
        ])
      ],
      new Set(["gone"])
    );

    expect(ids(merged[0].receipts)).toEqual(["keep"]);
  });

  it("copes with older payments that have no update time", () => {
    const legacy = {
      ...pending("p1", 0),
      updatedAt: undefined
    } as unknown as PendingPayment;
    const merged = mergePendingPayments(
      [legacy],
      [pending("p1", 5, [receipt("r-b", 10, "2026-11-06")])]
    );

    expect(merged[0].updatedAt).toBe(5);
    expect(total(merged[0])).toBe(10);
  });
});

describe("mergeData with pending payment receipts", () => {
  const income = (id: string, paymentId: string, receiptId: string) =>
    tx(id, 1, { type: "income", paymentId, receiptId });

  it("keeps receipts from both devices", () => {
    const merged = mergeData(
      data({ pendingPayments: [pending("p1", 10, [receipt("r-a", 300, "2026-11-05")])] }),
      data({ pendingPayments: [pending("p1", 20, [receipt("r-b", 200, "2026-11-06")])] })
    );

    expect(total(merged.pendingPayments[0])).toBe(500);
  });

  it("removes the receipt when its income entry was deleted on another device", () => {
    const staleReceipts = [
      receipt("r-1", 100, "2026-11-05"),
      receipt("r-2", 700, "2026-11-06")
    ];

    const merged = mergeData(
      data({
        transactions: [income("t-1", "p1", "r-1"), income("t-2", "p1", "r-2")],
        pendingPayments: [pending("p1", 10, staleReceipts)]
      }),
      data({
        transactions: [income("t-1", "p1", "r-1")],
        pendingPayments: [pending("p1", 20, [staleReceipts[0]])],
        deletedTransactionIds: ["t-2"]
      })
    );

    expect(ids(merged.transactions)).toEqual(["t-1"]);
    expect(ids(merged.pendingPayments[0].receipts)).toEqual(["r-1"]);
  });

  it("does not bring back a payment that was deleted", () => {
    const merged = mergeData(
      data({ pendingPayments: [pending("p1", 10, [receipt("r-a", 1, "2026-11-05")])] }),
      data({ deletedTransactionIds: ["p1"] })
    );

    expect(merged.pendingPayments).toEqual([]);
  });

  it("lets a restore win, so the other side's receipts are not mixed in", () => {
    const merged = mergeData(
      data({ pendingPayments: [pending("p1", 10, [receipt("r-a", 300, "2026-11-05")])] }),
      data({
        pendingPayments: [pending("p1", 20, [receipt("r-b", 200, "2026-11-06")])],
        restoreEpoch: 5
      })
    );

    expect(ids(merged.pendingPayments[0].receipts)).toEqual(["r-b"]);
  });
});

describe("nextRestoreEpoch", () => {
  it("uses the phone's time when no restore is known", () => {
    expect(nextRestoreEpoch([], 1000)).toBe(1000);
    expect(nextRestoreEpoch([undefined, 500], 1000)).toBe(1000);
  });

  it("ignores a restore marker from a clock that was far ahead (audit 001)", () => {
    const future = 1000 + 30 * 24 * 60 * 60 * 1000;

    expect(nextRestoreEpoch([future], 1000)).toBe(1000);
  });

  it("still goes above a marker that is under a day ahead", () => {
    const anHourAhead = 1000 + 60 * 60 * 1000;

    expect(nextRestoreEpoch([anHourAhead], 1000)).toBe(anHourAhead + 1);
  });

  it("goes above a restore with the same time", () => {
    expect(nextRestoreEpoch([1000], 1000)).toBe(1001);
  });

  it("lets a slow-clock restore still beat the one it has seen", () => {
    const seen = 5000;
    const slowClockNow = 100;
    const mine = nextRestoreEpoch([seen], slowClockNow);

    const merged = mergeData(
      data({ transactions: [tx("restored", 1)], restoreEpoch: mine }),
      data({ transactions: [tx("older-restore", 1)], restoreEpoch: seen })
    );

    expect(ids(merged.transactions)).toEqual(["restored"]);
  });
});

describe("restore markers from a wrong clock (audit 001)", () => {
  const NOW = 1_000_000;
  const farFuture = NOW + 30 * 24 * 60 * 60 * 1000;

  it("does not let a far-future marker wipe the other side", () => {
    const merged = mergeData(
      data({ transactions: [tx("mine", 1)] }),
      data({ transactions: [tx("theirs", 1)], restoreEpoch: farFuture }),
      NOW
    );

    expect(ids(merged.transactions)).toEqual(["mine", "theirs"]);
  });

  it("drops the far-future marker from the merged result", () => {
    const merged = mergeData(
      data({ transactions: [tx("a", 1)], restoreEpoch: farFuture }),
      data({ transactions: [tx("b", 1)] }),
      NOW
    );

    expect(merged.restoreEpoch).toBeUndefined();
  });

  it("still honours a marker under a day ahead", () => {
    const soon = NOW + 60 * 60 * 1000;
    const merged = mergeData(
      data({ transactions: [tx("old", 1)] }),
      data({ transactions: [tx("restored", 1)], restoreEpoch: soon }),
      NOW
    );

    expect(ids(merged.transactions)).toEqual(["restored"]);
    expect(merged.restoreEpoch).toBe(soon);
  });
});

describe("restoreLoser (audit 001)", () => {
  const NOW = 1_000_000;

  it("returns the local copy when the cloud restore wins", () => {
    const local = data({ transactions: [tx("local", 1)], restoreEpoch: 100 });
    const cloud = data({ transactions: [tx("cloud", 1)], restoreEpoch: 200 });

    expect(restoreLoser(local, cloud, NOW)).toBe(local);
  });

  it("returns the cloud copy when the local restore wins", () => {
    const local = data({ restoreEpoch: 300 });
    const cloud = data({ transactions: [tx("cloud", 1)], restoreEpoch: 200 });

    expect(restoreLoser(local, cloud, NOW)).toBe(cloud);
  });

  it("returns nothing when both sides merge normally", () => {
    expect(restoreLoser(data(), data(), NOW)).toBeUndefined();
    expect(
      restoreLoser(data({ restoreEpoch: 5 }), data({ restoreEpoch: 5 }), NOW)
    ).toBeUndefined();
  });

  it("returns nothing for a far-future marker, because nothing is discarded", () => {
    const cloud = data({ restoreEpoch: NOW + 30 * 24 * 60 * 60 * 1000 });

    expect(restoreLoser(data(), cloud, NOW)).toBeUndefined();
  });
});
