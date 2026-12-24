import { describe, expect, it } from "vitest";
import type {
  Budget,
  Category,
  PendingPayment,
  RecurringEntry,
  Transaction
} from "../../types";
import { deleteBlocker } from "./categoryDelete";

const cat = (name: string, type: Category["type"]): Category => ({
  id: `${type}-${name}`,
  name,
  type,
  color: "#000",
  icon: "circle"
});

const none = {
  transactions: [] as Transaction[],
  budgets: [] as Budget[],
  recurringEntries: [] as RecurringEntry[],
  pendingPayments: [] as PendingPayment[]
};

const tx = (category: string, type: Transaction["type"]) =>
  ({ id: `t-${category}-${type}`, category, type }) as Transaction;
const budget = (category: string) => ({ id: `b-${category}`, category }) as Budget;
const recurring = (category: string, type: RecurringEntry["type"]) =>
  ({ id: `r-${category}-${type}`, category, type }) as RecurringEntry;
const pending = (category: string) =>
  ({ id: `p-${category}`, category }) as PendingPayment;

describe("deleteBlocker", () => {
  it("lets an unused category be deleted", () => {
    expect(deleteBlocker(cat("Food", "expense"), none)).toBeNull();
    expect(deleteBlocker(cat("Salary", "income"), none)).toBeNull();
  });

  it("blocks a category that has transactions", () => {
    const message = deleteBlocker(cat("Food", "expense"), {
      ...none,
      transactions: [tx("Food", "expense"), tx("Food", "expense")]
    });

    expect(message).toContain('"Food" is used by 2 transactions');
  });

  it("does not mix an income and an expense category with the same name", () => {
    const used = { ...none, transactions: [tx("Gift", "income")] };

    expect(deleteBlocker(cat("Gift", "expense"), used)).toBeNull();
    expect(deleteBlocker(cat("Gift", "income"), used)).not.toBeNull();
  });

  it("blocks an expense category that has a budget", () => {
    const message = deleteBlocker(cat("Food", "expense"), {
      ...none,
      budgets: [budget("Food")]
    });

    expect(message).toBe('"Food" has 1 budget. Remove it in Budgets first.');
  });

  it("ignores a budget with the same name when the category is income", () => {
    expect(
      deleteBlocker(cat("Food", "income"), { ...none, budgets: [budget("Food")] })
    ).toBeNull();
  });

  it("blocks a category that a recurring entry still uses", () => {
    const message = deleteBlocker(cat("Rent", "expense"), {
      ...none,
      recurringEntries: [recurring("Rent", "expense")]
    });

    expect(message).toBe(
      '"Rent" is used by 1 recurring entry. Change it in Recurring first.'
    );
  });

  it("uses the plural for several recurring entries", () => {
    const message = deleteBlocker(cat("Rent", "expense"), {
      ...none,
      recurringEntries: [recurring("Rent", "expense"), recurring("Rent", "expense")]
    });

    expect(message).toBe(
      '"Rent" is used by 2 recurring entries. Change them in Recurring first.'
    );
  });

  it("ignores a recurring entry of the other type", () => {
    expect(
      deleteBlocker(cat("Rent", "income"), {
        ...none,
        recurringEntries: [recurring("Rent", "expense")]
      })
    ).toBeNull();
  });

  it("blocks an income category that a pending payment still uses", () => {
    const message = deleteBlocker(cat("Salary", "income"), {
      ...none,
      pendingPayments: [pending("Salary")]
    });

    expect(message).toBe(
      '"Salary" is used by 1 pending payment. Change its category in Pending first.'
    );
  });

  it("ignores pending payments for an expense category", () => {
    expect(
      deleteBlocker(cat("Salary", "expense"), {
        ...none,
        pendingPayments: [pending("Salary")]
      })
    ).toBeNull();
  });

  it("reports transactions before anything else", () => {
    const message = deleteBlocker(cat("Food", "expense"), {
      transactions: [tx("Food", "expense")],
      budgets: [budget("Food")],
      recurringEntries: [recurring("Food", "expense")],
      pendingPayments: []
    });

    expect(message).toContain("transaction");
  });
});
