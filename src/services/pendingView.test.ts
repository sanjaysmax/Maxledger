import { describe, expect, it } from "vitest";
import type { PendingPayment } from "../types";
import { formatDate } from "./format";
import {
  daysUntil,
  dueInfo,
  plural,
  progressPercent,
  rupees
} from "./pendingView";

function payment(overrides: Partial<PendingPayment> = {}): PendingPayment {
  return {
    id: "p1",
    customerName: "Asha",
    expectedAmount: 1000,
    expectedDate: "2026-12-20",
    status: "pending",
    receipts: [],
    notes: "",
    createdAt: 1,
    updatedAt: 1,
    ...overrides
  };
}

const TODAY = "2026-12-19";

describe("rupees", () => {
  it("uses Indian digit grouping", () => {
    expect(rupees(125000)).toBe("₹1,25,000");
    expect(rupees(1234567.5)).toBe("₹12,34,567.5");
  });

  it("shows at most two decimals", () => {
    expect(rupees(10.256)).toBe("₹10.26");
    expect(rupees(0)).toBe("₹0");
  });
});

describe("plural", () => {
  it("adds s except for one", () => {
    expect(plural(1, "day")).toBe("1 day");
    expect(plural(0, "day")).toBe("0 days");
    expect(plural(5, "payment")).toBe("5 payments");
  });
});

describe("daysUntil", () => {
  it("counts whole days, negative once passed", () => {
    expect(daysUntil("2026-12-20", TODAY)).toBe(1);
    expect(daysUntil("2026-12-19", TODAY)).toBe(0);
    expect(daysUntil("2026-12-10", TODAY)).toBe(-9);
  });

  it("crosses month and year ends", () => {
    expect(daysUntil("2027-01-01", TODAY)).toBe(13);
    expect(daysUntil("2028-03-01", "2028-02-28")).toBe(2);
  });
});

describe("progressPercent", () => {
  it("rounds and stays between 0 and 100", () => {
    expect(progressPercent(1000, 400)).toBe(40);
    expect(progressPercent(3, 1)).toBe(33);
    expect(progressPercent(1000, 1500)).toBe(100);
    expect(progressPercent(1000, 0)).toBe(0);
  });

  it("is 0 when nothing is expected", () => {
    expect(progressPercent(0, 500)).toBe(0);
    expect(progressPercent(-10, 5)).toBe(0);
  });
});

describe("dueInfo", () => {
  it("marks past dates late and says how many days", () => {
    const info = dueInfo(payment({ expectedDate: "2026-12-17" }), "overdue", TODAY);
    expect(info?.tone).toBe("late");
    expect(info?.text).toBe(`Overdue by 2 days · ${formatDate("2026-12-17")}`);
  });

  it("uses singular for one day late", () => {
    const info = dueInfo(payment({ expectedDate: "2026-12-18" }), "overdue", TODAY);
    expect(info?.text.startsWith("Overdue by 1 day ·")).toBe(true);
  });

  it("says due today and due tomorrow", () => {
    expect(dueInfo(payment({ expectedDate: TODAY }), "pending", TODAY)).toEqual({
      text: "Due today",
      tone: "soon"
    });
    expect(dueInfo(payment({ expectedDate: "2026-12-20" }), "pending", TODAY)).toEqual({
      text: `Due tomorrow · ${formatDate("2026-12-20")}`,
      tone: "soon"
    });
  });

  it("is soon up to 7 days and calm after", () => {
    expect(dueInfo(payment({ expectedDate: "2026-12-26" }), "pending", TODAY)?.tone).toBe(
      "soon"
    );
    expect(dueInfo(payment({ expectedDate: "2026-12-27" }), "pending", TODAY)).toEqual({
      text: `Due ${formatDate("2026-12-27")}`,
      tone: "calm"
    });
  });

  it("asks for a date when none is set on an open payment", () => {
    expect(dueInfo(payment({ expectedDate: "" }), "pending", TODAY)).toEqual({
      text: "No due date set",
      tone: "calm"
    });
  });

  it("is calm for paid and cancelled, and empty without a date", () => {
    expect(dueInfo(payment({ expectedDate: "2026-12-01" }), "paid", TODAY)).toEqual({
      text: `Expected ${formatDate("2026-12-01")}`,
      tone: "calm"
    });
    expect(dueInfo(payment({ expectedDate: "" }), "cancelled", TODAY)).toBeNull();
  });
});
