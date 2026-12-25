// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { buttonNamed, click, render, unmountAll } from "../../testing/render";
import CashPaymentSheet from "./CashPaymentSheet";
import type { CashDistribution } from "../../types";

afterEach(unmountAll);

const event: CashDistribution = {
  id: "e",
  eventName: "Wedding",
  eventAttendedDate: "2026-12-01",
  createdAt: 1,
  updatedAt: 1,
  members: [
    { id: "m", teamMemberId: "t", memberName: "Ravi", allocatedAmount: 500, payments: [] }
  ]
};

describe("CashPaymentSheet wallet option", () => {
  it("saves the payment and its expense together, once", async () => {
    const onWallet = vi.fn();
    const onChange = vi.fn();

    render(
      <CashPaymentSheet
        distributions={[event]}
        eventId="e"
        memberId="m"
        initialAmount="500"
        transactions={[]}
        onDistributionsChange={onChange}
        onWalletEntries={onWallet}
        onClosed={() => {}}
      />
    );

    const button = buttonNamed("Payment from my wallet");
    await click(button);
    await click(button);

    expect(onChange).not.toHaveBeenCalled();
    expect(onWallet).toHaveBeenCalledTimes(1);

    const [entries, next] = onWallet.mock.calls[0];
    expect(entries[0]).toMatchObject({ type: "expense", amount: 500 });
    expect(entries[0].walletPaymentId).toBe(next[0].members[0].payments[0].id);
  });
});
