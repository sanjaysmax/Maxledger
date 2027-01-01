import { describe, expect, it } from "vitest";
import type { CashDistribution, Transaction } from "../../types";
import { buildCalendarEntries } from "./financialCalendar";
import { buildForecast, forecastWindow } from "./forecast";
import { estimateUsualSpending, monthlyExpenseBaseline } from "./forecastItems";

const today = "2027-01-01";

const expense = (id: string, date: string, extra: Partial<Transaction> = {}) => ({
  id,
  title: "x",
  amount: 900,
  category: "Food",
  type: "expense" as const,
  date,
  createdAt: 1,
  updatedAt: 1,
  ...extra
});

const history = [
  "2026-10-10",
  "2026-10-11",
  "2026-11-12",
  "2026-11-13",
  "2026-12-14"
].map((date, index) => expense(`t${index}`, date));

const wallet = expense("w", "2026-12-15", { amount: 5000, walletPaymentId: "p1" });

const event: CashDistribution = {
  id: "e",
  eventName: "Wedding",
  eventAttendedDate: "2026-12-01",
  createdAt: 1,
  updatedAt: 1,
  members: [
    {
      id: "m",
      teamMemberId: "t",
      memberName: "Arun",
      allocatedAmount: 500,
      payments: [{ id: "p1", amount: 500, paidDate: today, createdAt: 1 }]
    }
  ]
};

describe("planner", () => {
  it("shows a wallet payment once on the calendar", () => {
    const shown = (events: CashDistribution[]) =>
      buildCalendarEntries(
        {
          transactions: [expense("w", today, { walletPaymentId: "p1" })],
          pendingPayments: [],
          budgets: [],
          categories: [],
          cashDistributions: events
        },
        { from: today, to: today, today }
      ).map(entry => entry.kind);

    expect(shown([event])).toEqual(["team_payment"]);
    // The event is gone: the expense is still real money.
    expect(shown([])).toEqual(["expense"]);
  });

  it("gives one estimate for a range that starts later", () => {
    const result = buildForecast(
      {
        transactions: history,
        pendingPayments: [],
        recurringEntries: [],
        cashDistributions: [],
        deletedTransactionIds: []
      },
      {
        window: forecastWindow("custom", today, {
          from: "2027-02-01",
          to: "2027-02-10"
        })!,
        today
      }
    );

    expect(result.closingWithEstimatePaise).toBe(
      result.rows[result.rows.length - 1].balanceWithEstimatePaise
    );
  });

  it("does not count money I will get back as usual spending", () => {
    const all = [...history, wallet];

    expect(estimateUsualSpending(all, today)).toEqual(
      estimateUsualSpending(history, today)
    );
    expect(monthlyExpenseBaseline(all, today)).toEqual(
      monthlyExpenseBaseline(history, today)
    );
  });
});
