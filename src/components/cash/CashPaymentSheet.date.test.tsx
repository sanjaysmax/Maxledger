// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buttonNamed, click, render, type, unmountAll } from "../../testing/render";
import CashPaymentSheet from "./CashPaymentSheet";
import type { CashDistribution, Transaction } from "../../types";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 30, 12));
});

afterEach(() => {
  unmountAll();
  vi.useRealTimers();
});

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
      memberName: "Ravi",
      allocatedAmount: 500,
      payments: [{ id: "p", amount: 200, paidDate: "2026-12-02", createdAt: 1 }]
    }
  ]
};

const walletExpense: Transaction = {
  id: "w",
  type: "expense",
  title: "Ravi",
  amount: 200,
  category: "Team",
  date: "2026-12-02",
  notes: "",
  walletPaymentId: "p",
  createdAt: 1,
  updatedAt: 1
};

function open(receivePaymentId?: string) {
  const onChange = vi.fn();
  const onWallet = vi.fn();

  render(
    <CashPaymentSheet
      distributions={[event]}
      eventId="e"
      memberId="m"
      initialAmount="100"
      receivePaymentId={receivePaymentId}
      transactions={[walletExpense]}
      onDistributionsChange={onChange}
      onWalletEntries={onWallet}
      onClosed={() => {}}
    />
  );

  return { onChange, onWallet };
}

const setDate = (value: string) =>
  type(document.querySelector("#cash-payment-date"), value);
const dateError = () => document.querySelector("#cash-payment-date-error")?.textContent;

describe("CashPaymentSheet date checks", () => {
  for (const name of ["Save Payment", "Payment from my wallet"]) {
    it(`${name} refuses a blank or future date`, async () => {
      const { onChange, onWallet } = open();

      for (const value of ["", "2026-12-31"]) {
        setDate(value);
        await click(buttonNamed(name));

        expect(dateError()).toBe("Choose the payment date. It cannot be in the future.");
      }

      expect(onChange).not.toHaveBeenCalled();
      expect(onWallet).not.toHaveBeenCalled();
    });
  }

  it("Save Received refuses a blank or future date, then accepts a fixed one", async () => {
    const { onWallet } = open("p");

    for (const value of ["", "2026-12-31"]) {
      setDate(value);
      await click(buttonNamed("Save Received"));

      expect(dateError()).toBe(
        "Choose the date you received it. It cannot be in the future."
      );
    }

    expect(onWallet).not.toHaveBeenCalled();

    setDate("2026-12-30");
    expect(dateError()).toBe("");
    await click(buttonNamed("Save Received"));

    expect(onWallet).toHaveBeenCalledTimes(1);
    expect(onWallet.mock.calls[0][0][0]).toMatchObject({ date: "2026-12-30" });
  });
});
