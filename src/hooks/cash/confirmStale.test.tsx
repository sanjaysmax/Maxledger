// @vitest-environment jsdom
// MAX-AUDIT-112: the data can change while an "Are you sure?" box is open.
import { act, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderHook, unmountAll } from "../../testing/render";
import type { CashDistribution } from "../../types";
import { useCashEventActions } from "./useCashEventActions";

const confirmAction = vi.hoisted(() => vi.fn());
vi.mock("../../services/ui/confirm", () => ({ confirmAction }));
vi.mock("../../services/ui/toast", () => ({ showToast: vi.fn() }));

afterEach(() => {
  unmountAll();
  confirmAction.mockReset();
});

const member = (id: string) => ({
  id,
  teamMemberId: id,
  memberName: id,
  allocatedAmount: 500,
  payments: [] as { id: string; amount: number; paidDate: string; createdAt: number }[]
});

const event: CashDistribution = {
  id: "e1",
  eventName: "Wedding",
  eventAttendedDate: "2026-01-01",
  createdAt: 1,
  updatedAt: 1,
  members: [member("m1"), member("m2")]
};

// The other phone paid m1 in full.
const synced: CashDistribution = {
  ...event,
  updatedAt: 2,
  members: [
    {
      ...member("m1"),
      payments: [{ id: "pB", amount: 500, paidDate: "2026-01-02", createdAt: 2 }]
    },
    member("m2")
  ]
};

function setup() {
  const onChange = vi.fn();
  const answers: ((yes: boolean) => void)[] = [];
  confirmAction.mockImplementation(
    () => new Promise<boolean>(resolve => answers.push(resolve))
  );
  let sync = (_items: CashDistribution[]) => {};

  const hook = renderHook(() => {
    const [distributions, setDistributions] = useState([event]);
    sync = setDistributions;
    return useCashEventActions({
      distributions,
      onDistributionsChange: onChange,
      onWalletEntries: vi.fn()
    });
  });

  return {
    hook,
    onChange,
    sync: (items: CashDistribution[]) => act(() => sync(items)),
    answer: (yes: boolean) => act(async () => answers.shift()?.(yes))
  };
}

describe("Record all payments while the data changes", () => {
  it("asks again with the new total and keeps the other phone's payment", async () => {
    const { hook, onChange, sync, answer } = setup();

    act(() => void hook.current.card.payAll(event));
    sync([synced]);
    await answer(true);

    expect(onChange).not.toHaveBeenCalled();
    expect(confirmAction).toHaveBeenCalledTimes(2);
    expect(confirmAction.mock.calls[1][0]).toContain("500");

    await answer(true);

    const [paid] = onChange.mock.calls[0][0] as CashDistribution[];
    expect(paid.members[0].payments.map(item => item.id)).toEqual(["pB"]);
    expect(paid.members[1].payments.map(item => item.amount)).toEqual([500]);
  });

  it("saves nothing when the event was deleted meanwhile", async () => {
    const { hook, onChange, sync, answer } = setup();

    act(() => void hook.current.card.payAll(event));
    sync([]);
    await answer(true);

    expect(onChange).not.toHaveBeenCalled();
  });
});
