// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { buttonNamed, click, render, unmountAll } from "../../testing/render";
import type { CashDistribution } from "../../types";
import CashEventCard from "./CashEventCard";

afterEach(unmountAll);

const member = (id: string, memberName: string, paid: number) => ({
  id,
  memberName,
  allocatedAmount: 500,
  payments: paid ? [{ id: `p-${id}`, amount: paid, paidDate: "2026-12-02" }] : []
});

const event = {
  id: "e1",
  eventName: "Wedding",
  eventAttendedDate: "2026-12-01",
  members: [member("m1", "Asha", 500), member("m2", "Bala", 200)],
  createdAt: 1,
  updatedAt: 1
} as unknown as CashDistribution;

function show(menuOpen = false) {
  const handlers = {
    onPay: vi.fn(),
    onPayAll: vi.fn(),
    onReceive: vi.fn(),
    onDelete: vi.fn(),
    onCloseMenu: vi.fn()
  };
  const host = render(
    <CashEventCard
      event={event}
      eventCategories={[]}
      expanded={false}
      menuOpen={menuOpen}
      pendingPayments={[]}
      onPendingPaymentsChange={vi.fn()}
      transactions={[]}
      expenseCategories={[]}
      onAddEventExpense={vi.fn()}
      onToggleDetails={vi.fn()}
      onShowDetails={vi.fn()}
      onDeletePayment={vi.fn()}
      onToggleMenu={vi.fn()}
      onEdit={vi.fn()}
      onDuplicate={vi.fn()}
      {...handlers}
    />
  );
  return { host, ...handlers };
}

describe("CashEventCard", () => {
  it("offers Pay only for members still owed", async () => {
    const { host, onPay, onPayAll } = show();

    expect(buttonNamed("Record payment for Asha")).toBeUndefined();
    await click(buttonNamed("Record payment for Bala"));
    await click(buttonNamed("Pay all pending for Wedding"));

    expect(onPay).toHaveBeenCalledWith(event, event.members[1]);
    expect(onPayAll).toHaveBeenCalledWith(event);
    expect(
      host.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow")
    ).toBe("70");
  });

  it("closes the menu before deleting", async () => {
    const { onDelete, onCloseMenu } = show(true);

    await click(buttonNamed("Delete"));

    expect(onCloseMenu).toHaveBeenCalled();
    expect(onDelete).toHaveBeenCalledWith("e1");
  });
});
