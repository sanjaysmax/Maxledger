import { describe, expect, it } from "vitest";
import type { PendingPayment } from "../../types";
import { buildPendingList, matchesSearch, matchesStatus } from "./pendingList";

const TODAY = "2026-12-20";
const NOW = new Date(2026, 11, 20, 12, 0, 0);

function payment(overrides: Partial<PendingPayment> = {}): PendingPayment {
  return {
    id: "p1",
    customerName: "Asha",
    expectedAmount: 1000,
    expectedDate: "2026-12-25",
    status: "pending",
    receipts: [],
    notes: "",
    createdAt: 1,
    updatedAt: 1,
    ...overrides
  };
}

const receipt = (amount: number) => ({
  id: `r${amount}`,
  amount,
  receivedDate: "2026-12-10",
  method: "Cash",
  createdAt: 1
});

describe("matchesSearch", () => {
  it("matches everything when the query is empty", () => {
    expect(matchesSearch(payment(), "")).toBe(true);
  });

  it("matches customer, client, location and notes", () => {
    const item = payment({ clientName: "Rao", location: "Hyderabad", notes: "Advance" });

    expect(matchesSearch(item, "asha")).toBe(true);
    expect(matchesSearch(item, "rao")).toBe(true);
    expect(matchesSearch(item, "hyder")).toBe(true);
    expect(matchesSearch(item, "advance")).toBe(true);
    expect(matchesSearch(item, "nobody")).toBe(false);
  });

  it("matches the expected amount typed plain", () => {
    expect(matchesSearch(payment({ expectedAmount: 50000 }), "50000")).toBe(true);
  });

  it("matches the expected amount typed with commas or a rupee sign", () => {
    const item = payment({ expectedAmount: 150000 });

    expect(matchesSearch(item, "1,50,000")).toBe(true);
    expect(matchesSearch(item, "₹1,50,000")).toBe(true);
    expect(matchesSearch(payment({ expectedAmount: 50000 }), "50,000")).toBe(true);
  });

  it("does not match a different amount", () => {
    expect(matchesSearch(payment({ expectedAmount: 50000 }), "60,000")).toBe(false);
  });

  it("does not turn a text query into an amount match", () => {
    expect(matchesSearch(payment({ expectedAmount: 1000 }), ",")).toBe(false);
  });
});

describe("matchesStatus", () => {
  it("treats current as pending, partly paid and overdue", () => {
    expect(matchesStatus(payment(), "current", TODAY)).toBe(true);
    expect(matchesStatus(payment({ receipts: [receipt(1000)] }), "current", TODAY)).toBe(
      false
    );
    expect(matchesStatus(payment({ status: "cancelled" }), "current", TODAY)).toBe(false);
  });

  it("uses the given day for overdue", () => {
    const item = payment({ expectedDate: "2026-12-20" });

    expect(matchesStatus(item, "overdue", "2026-12-20")).toBe(false);
    expect(matchesStatus(item, "overdue", "2026-12-21")).toBe(true);
  });
});

describe("buildPendingList", () => {
  const payments = [
    payment({ id: "late", customerName: "Late", expectedDate: "2026-12-10" }),
    payment({ id: "later", customerName: "Later", expectedDate: "2026-12-30" }),
    payment({ id: "nodate", customerName: "No date", expectedDate: "" }),
    payment({
      id: "part",
      customerName: "Part",
      expectedDate: "2026-12-22",
      receipts: [receipt(100)]
    }),
    payment({ id: "paid", customerName: "Paid", receipts: [receipt(1000)] }),
    payment({ id: "gone", customerName: "Gone", status: "cancelled" })
  ];

  const base = {
    payments,
    datePreset: "all" as const,
    query: "",
    today: TODAY,
    now: NOW
  };

  it("shows active payments by default, soonest first and undated last", () => {
    const { filteredPayments } = buildPendingList({ ...base, filter: "current" });

    expect(filteredPayments.map(item => item.id)).toEqual([
      "late",
      "part",
      "later",
      "nodate"
    ]);
  });

  it("counts every chip from the same search", () => {
    const { statusChips } = buildPendingList({ ...base, filter: "current" });
    const counts = Object.fromEntries(statusChips.map(chip => [chip.id, chip.count]));

    expect(counts).toEqual({
      current: 4,
      all: 6,
      pending: 2,
      partially_paid: 1,
      overdue: 1,
      paid: 1,
      cancelled: 1
    });
  });

  it("labels the first chip Active", () => {
    const { statusChips } = buildPendingList({ ...base, filter: "current" });

    expect(statusChips[0]).toMatchObject({ id: "current", label: "Active" });
  });

  it("applies the search to the list and the counts", () => {
    const result = buildPendingList({ ...base, query: "late", filter: "all" });

    expect(result.filteredPayments.map(item => item.id)).toEqual(["late", "later"]);
    expect(result.statusChips.find(chip => chip.id === "all")?.count).toBe(2);
  });

  it("limits the list to the chosen month by expected date", () => {
    const { filteredPayments } = buildPendingList({
      ...base,
      datePreset: "this-month",
      filter: "all"
    });

    expect(filteredPayments.some(item => item.id === "nodate")).toBe(false);
    expect(filteredPayments.some(item => item.id === "late")).toBe(true);
  });

  it("moves a payment to overdue when the day changes", () => {
    const due = [payment({ expectedDate: "2026-12-20" })];
    const args = { ...base, payments: due, filter: "overdue" as const };

    expect(
      buildPendingList({ ...args, today: "2026-12-20" }).filteredPayments
    ).toHaveLength(0);
    expect(
      buildPendingList({ ...args, today: "2026-12-21" }).filteredPayments
    ).toHaveLength(1);
  });
});
