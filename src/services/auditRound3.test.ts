// @vitest-environment jsdom
// MAX-AUDIT-102, 115, 116, 117, 121, 122.
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AppData, PendingPayment, Transaction } from "../types";
import { useDataHandlers } from "../hooks/data/useDataHandlers";
import { budgetSpentInMonth } from "./categories/budgetView";
import { fullDataSheets } from "./exports/excel";
import { buildXlsx } from "./exports/xlsx";
import { monthOverMonth } from "./insights/insights";
import { analyzePending } from "./pending/pendingAnalysis";
import { dismissToast, showToast } from "./ui/toast";

const entry = (id: string, extra: Partial<Transaction> = {}): Transaction => ({
  id,
  type: "expense",
  title: id,
  amount: 100,
  category: "Food",
  date: "2026-12-01",
  createdAt: 1,
  updatedAt: 1,
  ...extra
});

const data: AppData = {
  transactions: [],
  pendingPayments: [],
  categories: [],
  accounts: [{ id: "u", name: "Main", upiId: "a@bank", isDefault: true }],
  budgets: [],
  teamMembers: [],
  cashDistributions: [],
  deletedTransactionIds: []
};

afterEach(() => {
  dismissToast();
  document.body.replaceChildren();
});

describe("totals", () => {
  it("counts money received on a cancelled payment, but not as expected", () => {
    const cancelled: PendingPayment = {
      id: "p",
      customerName: "Ravi",
      expectedAmount: 1000,
      expectedDate: "",
      status: "cancelled",
      receipts: [
        { id: "r", amount: 300, receivedDate: "2026-12-01", method: "", notes: "" }
      ],
      createdAt: 1,
      updatedAt: 1
    } as PendingPayment;

    const result = analyzePending([cancelled], "2026-12-02");

    expect([result.received, result.expected, result.outstanding]).toEqual([300, 0, 0]);
  });

  it("leaves wallet money out of budgets and comparisons", () => {
    const rows = [
      entry("own"),
      entry("wallet", { amount: 900, walletPaymentId: "w" }),
      entry("back", { type: "income", amount: 900, walletPaymentId: "w" })
    ];

    expect(budgetSpentInMonth([], rows, "2026-12", "Overall")).toBe(100);

    const change = monthOverMonth(rows, "2026-12");
    expect([change.expenses.current, change.income.current]).toEqual([100, 0]);
  });
});

it("says when money received cannot be saved", () => {
  const setData = vi.fn();
  const handlers = useDataHandlers({
    setData,
    dataRef: { current: data },
    applyUndoable: vi.fn(),
    onRestored: vi.fn()
  });

  handlers.handleWalletEntries([entry("x", { type: "income", walletPaymentId: "gone" })]);

  expect(document.body.textContent).toContain("was not saved");
});

it("keeps the Undo message until it goes, then shows the next one", () => {
  showToast("Deleted", { hold: true, actions: [{ label: "Undo", onClick: vi.fn() }] });
  showToast("Saved to Downloads");

  expect(document.body.textContent).toContain("Undo");
  expect(document.body.textContent).not.toContain("Saved to Downloads");

  (document.querySelector('[aria-label="Dismiss"]') as HTMLElement).click();

  expect(document.body.textContent).toContain("Saved to Downloads");
});

describe("Excel", () => {
  it("has a sheet for every kind of record", () => {
    const names = fullDataSheets(data).map(sheet => sheet.name);

    expect(names).toEqual(
      expect.arrayContaining(["Recurring", "My Bills", "UPI Accounts", "Clients"])
    );
  });

  it("styles negative amounts with a minus and Indian commas", () => {
    const bytes = buildXlsx([
      {
        name: "S",
        headers: ["Amount"],
        rows: [[-1234567], [-12345678], [-500]],
        moneyColumns: [0]
      }
    ]);
    const xml = new TextDecoder().decode(bytes);

    expect(xml).toContain('<c r="A4" s="13"');
    expect(xml).toContain('<c r="A5" s="20"');
    expect(xml).toContain('<c r="A6" s="12"');
  });
});
