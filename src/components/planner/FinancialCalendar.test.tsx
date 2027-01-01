// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buttonNamed, click, render, unmountAll } from "../../testing/render";
import type { PendingPayment } from "../../types";
import FinancialCalendar from "./FinancialCalendar";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 5, 15, 12));
});
afterEach(() => {
  unmountAll();
  vi.useRealTimers();
});

const payment: PendingPayment = {
  id: "p1",
  customerName: "Meena",
  expectedAmount: 1000,
  expectedDate: "2026-06-15",
  status: "pending",
  receipts: [],
  createdAt: 1,
  updatedAt: 1
};

/** Opens today's entry for the pending payment and returns what can be done. */
async function open() {
  const onReceive = vi.fn();
  render(
    <FinancialCalendar
      transactions={[]}
      pendingPayments={[payment]}
      recurringEntries={[]}
      cashDistributions={[]}
      budgets={[]}
      categories={[]}
      deletedTransactionIds={[]}
      onReceive={onReceive}
      onOpenTransaction={vi.fn()}
      onOpenSettings={vi.fn()}
    />
  );
  await click(buttonNamed("Day"));
  await click(document.querySelector(".pc-entry-head"));
  return onReceive;
}

const amount = () => document.querySelector<HTMLInputElement>('[name="amount"]')!;
const submit = () =>
  act(async () => {
    document.querySelector("form")!.requestSubmit();
  });

describe("FinancialCalendar", () => {
  it("records a part payment of what is due", async () => {
    const onReceive = await open();

    amount().value = "400";
    await submit();

    expect(onReceive).toHaveBeenCalledOnce();
    expect(onReceive.mock.calls[0][0]).toBe("p1");
    expect(onReceive.mock.calls[0][1]).toMatchObject({
      amount: 400,
      receivedDate: "2026-06-15"
    });
  });

  it("refuses more than is still due", async () => {
    const onReceive = await open();

    amount().value = "1000.01";
    await submit();

    expect(document.querySelector('[role="alert"]')?.textContent).toContain(
      "is still due"
    );
    expect(onReceive).not.toHaveBeenCalled();
  });

  it("moves to the new day when left open past midnight", async () => {
    await open();

    vi.setSystemTime(new Date(2026, 5, 16, 0, 1));
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });

    expect(document.body.textContent).toContain("16 June");
    expect(document.body.textContent).toContain("1 overdue");
  });
});
