// @vitest-environment jsdom
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderHook, unmountAll } from "../../testing/render";
import type { CashDistribution } from "../../types";
import { useCashEventActions } from "./useCashEventActions";

const confirmAction = vi.hoisted(() => vi.fn());
vi.mock("../../services/ui/confirm", () => ({ confirmAction }));
vi.mock("../../services/ui/toast", () => ({ showToast: vi.fn() }));
afterEach(unmountAll);

const payment = (id: string, amount: number) => ({
  id,
  amount,
  paidDate: "2026-01-02",
  createdAt: 1
});

const event: CashDistribution = {
  id: "e1",
  eventName: "Wedding",
  eventAttendedDate: "2026-01-01",
  createdAt: 1,
  updatedAt: 1,
  members: [
    {
      id: "m1",
      teamMemberId: "a",
      memberName: "Asha",
      allocatedAmount: 500,
      payments: [payment("p1", 200)]
    },
    {
      id: "m2",
      teamMemberId: "b",
      memberName: "Bala",
      allocatedAmount: 300,
      payments: [payment("p2", 300)]
    }
  ]
};

function setup() {
  const onChange = vi.fn();
  const hook = renderHook(() =>
    useCashEventActions({
      distributions: [event],
      onDistributionsChange: onChange,
      onWalletEntries: vi.fn()
    })
  );
  const saved = (): CashDistribution[] => onChange.mock.calls[0][0];

  return { hook, onChange, saved };
}

describe("useCashEventActions", () => {
  it("Pay All records only what is still pending", async () => {
    confirmAction.mockResolvedValue(true);
    const { hook, saved } = setup();

    await act(() => hook.current.card.payAll(event));

    const [asha, bala] = saved()[0].members;
    expect(asha.payments.map(item => item.amount)).toEqual([200, 300]);
    expect(bala.payments).toHaveLength(1);
  });

  it("Pay All saves nothing when the question is cancelled", async () => {
    confirmAction.mockResolvedValue(false);
    const { hook, onChange } = setup();

    await act(() => hook.current.card.payAll(event));

    expect(onChange).not.toHaveBeenCalled();
  });

  it("a duplicate starts unpaid, with new ids, and keeps the original", () => {
    const { hook, saved } = setup();

    act(() => hook.current.card.duplicate(event));

    const [copy, original] = saved();
    expect(original).toBe(event);
    expect(copy.id).not.toBe("e1");
    expect(copy.eventName).toBe("Wedding (Copy)");
    expect(copy.members.flatMap(member => member.payments)).toEqual([]);
    expect(copy.members.map(member => member.id)).not.toContain("m1");
    expect(hook.current.open.expandedEventId).toBe(copy.id);
  });

  it("deleting one payment leaves the others", () => {
    const { hook, saved } = setup();

    act(() => hook.current.card.deletePayment("e1", "m1", "p1"));

    expect(saved()[0].members.map(member => member.payments.length)).toEqual([0, 1]);
  });
});
