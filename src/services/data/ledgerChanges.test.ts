import { describe, expect, it } from "vitest";
import type { AppData, CashDistribution, Transaction } from "../../types";
import {
  addClient,
  addEventExpense,
  addTransaction,
  changeBudgets,
  changeCategories,
  changeClients,
  changeDashboardPreferences,
  changeDistributions,
  changeEventCategories,
  changePendingPayments,
  changeRecurringEntries,
  changeTeamMembers,
  editTransaction,
  ensureExpenseCategory,
  renameTransaction,
  withListDefaults
} from "./ledgerChanges";

const item = (id: string) => ({ id, name: id, createdAt: 1, updatedAt: 1 });
const entry = (id: string, extra: object = {}) =>
  ({
    id,
    title: id,
    category: "Food",
    amount: 10,
    type: "expense",
    date: "2026-01-01",
    createdAt: 1,
    updatedAt: 1,
    ...extra
  }) as Transaction;
const event = (id: string, category = "") =>
  ({
    id,
    eventName: id,
    category,
    members: [{ id: `${id}-m`, payments: [{ id: `${id}-p`, amount: 5 }] }]
  }) as unknown as CashDistribution;

const base = (extra: object = {}) =>
  ({
    transactions: [entry("t1")],
    pendingPayments: [],
    categories: [item("c1"), item("c2")],
    accounts: [],
    budgets: [item("b1"), item("b2")],
    recurringEntries: [item("r1"), item("r2")],
    teamMembers: [item("m1"), item("m2")],
    eventClients: [item("k1"), item("k2")],
    eventCategories: [item("e1"), item("e2")],
    cashDistributions: [event("d1"), event("d2")],
    deletedTransactionIds: ["old"],
    ...extra
  }) as unknown as AppData;

describe("removals are remembered, so sync cannot bring them back", () => {
  it("budgets", () => {
    const next = changeBudgets(base(), [item("b2")] as never);
    expect(next.budgets.map(b => b.id)).toEqual(["b2"]);
    expect(next.deletedTransactionIds).toEqual(["old", "b1"]);
  });

  it("recurring entries", () => {
    const next = changeRecurringEntries(base(), [item("r1")] as never);
    expect(next.deletedTransactionIds).toEqual(["old", "r2"]);
  });

  it("team members", () => {
    const next = changeTeamMembers(base(), [item("m1")] as never);
    expect(next.deletedTransactionIds).toEqual(["old", "m2"]);
  });

  it("clients, with pending payments only when a rename sends them", () => {
    const data = base({ pendingPayments: [item("p1")] });
    const kept = changeClients(data, [item("k1")] as never, [event("d1")]);
    // The second id is the name's own, so an event cannot bring the client back.
    expect(kept.deletedTransactionIds).toEqual(["old", "k2", "event-client-k2-2lj"]);
    expect(kept.pendingPayments).toBe(data.pendingPayments);
    const renamed = changeClients(data, data.eventClients!, [], []);
    expect(renamed.pendingPayments).toEqual([]);
  });

  it("event categories and any event dropped with them", () => {
    const next = changeEventCategories(base(), [item("e2")] as never, [event("d2")]);
    expect(next.deletedTransactionIds).toEqual(["old", "e1", "d1"]);
  });

  it("entry categories", () => {
    const next = changeCategories(base(), [item("c2")] as never, [], [], [], []);
    expect(next.deletedTransactionIds).toEqual(["old", "c1"]);
    expect([next.transactions, next.budgets, next.recurringEntries]).toEqual([
      [],
      [],
      []
    ]);
  });

  it("events and their payments", () => {
    const next = changeDistributions(base(), [event("d1")]);
    expect(next.deletedTransactionIds).toEqual(["old", "d2", "d2-p", "d2-m"]);
  });
});

describe("adding and editing", () => {
  it("adds a client", () => {
    const next = addClient(base(), "Zen", 9, "new");
    expect(next.eventClients!.at(-1)).toEqual({
      id: "new",
      name: "Zen",
      createdAt: 9,
      updatedAt: 9
    });
  });

  it("adds an event expense first, creating its category", () => {
    const next = addEventExpense(base(), entry("x", { category: "Travel" }), 9, "cat");
    expect(next.transactions.map(t => t.id)).toEqual(["x", "t1"]);
    expect(next.categories.map(c => c.name)).toContain("Travel");
  });

  it("adds an entry at the top", () => {
    expect(addTransaction(base(), entry("n")).transactions[0].id).toBe("n");
  });

  it("renames only the name of a payment-linked entry", () => {
    const [t] = renameTransaction(base(), "t1", "Hall", 9).transactions;
    expect([t.title, t.amount, t.updatedAt]).toEqual(["Hall", 10, 9]);
  });

  it("edits an entry, keeping a receipt's payment date only for income", () => {
    const data = base({ transactions: [entry("t1", { paymentDate: "2026-01-02" })] });
    const fields = {
      title: "New",
      category: "Food",
      subCategory: undefined,
      amount: 20,
      date: "2026-01-03",
      eventAttendedDate: undefined
    };
    const income = editTransaction(data, "t1", { ...fields, type: "income" }, 9);
    expect(income.transactions[0].paymentDate).toBe("2026-01-02");
    const expense = editTransaction(data, "t1", { ...fields, type: "expense" }, 9);
    expect(expense.transactions[0].paymentDate).toBeUndefined();
    expect(expense.transactions[0]).toMatchObject({ amount: 20, createdAt: 1 });
  });

  it("replaces pending payments and dashboard preferences only", () => {
    const data = base();
    expect(changePendingPayments(data, []).deletedTransactionIds).toEqual(["old"]);
    const preferences = { hidden: [] } as never;
    expect(changeDashboardPreferences(data, preferences).dashboardPreferences).toBe(
      preferences
    );
  });
});

describe("withListDefaults", () => {
  it("fills the lists an older copy does not have, and changes nothing else", () => {
    const next = withListDefaults({ transactions: [entry("t1")] } as AppData);
    expect([next.budgets, next.teamMembers, next.cashDistributions]).toEqual([
      [],
      [],
      []
    ]);
    expect(next.deletedTransactionIds).toEqual([]);
    expect(next.eventClients).toBeUndefined();
  });
});

describe("ensureExpenseCategory", () => {
  it("adds a missing expense category once and never duplicates", () => {
    const base = [
      { id: "c", name: "Food", type: "expense" as const, color: "#fff", icon: "circle" }
    ];

    expect(ensureExpenseCategory(base, " food ", 1, "n")).toBe(base);

    const added = ensureExpenseCategory(base, "Venue", 1, "n");

    expect(added).toHaveLength(2);
    expect(ensureExpenseCategory(added, "venue", 2, "m")).toBe(added);
  });
});
