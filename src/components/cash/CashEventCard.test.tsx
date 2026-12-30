// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { buttonNamed, click, render, unmountAll } from "../../testing/render";
import type { CashDistribution } from "../../types";
import CashEventCard from "./CashEventCard";
import { formatDate } from "../../services/money/format";
import {
  exportEventReceipt,
  exportEventTeamList,
  exportPaymentReceipt
} from "../../services/exports/cashFileExports";
import { walletTransaction } from "../../services/cash/walletPayment";

// The PDF files are the edge of this card; fake them.
vi.mock("../../services/exports/cashFileExports", () => ({
  exportEventReceipt: vi.fn(),
  exportEventTeamList: vi.fn(),
  exportPaymentReceipt: vi.fn()
}));

afterEach(() => {
  unmountAll();
  vi.clearAllMocks();
});

const member = (id: string, memberName: string, paid: number) => ({
  id,
  teamMemberId: id,
  memberName,
  allocatedAmount: 500,
  payments: paid
    ? [{ id: `p-${id}`, amount: paid, paidDate: "2026-12-02", createdAt: 1 }]
    : []
});

const event = {
  id: "e1",
  eventName: "Wedding",
  eventAttendedDate: "2026-12-01",
  members: [member("m1", "Asha", 500), member("m2", "Bala", 200)],
  createdAt: 1,
  updatedAt: 1
} as unknown as CashDistribution;

function show(
  menuOpen = false,
  extra: Partial<Parameters<typeof CashEventCard>[0]> = {}
) {
  const handlers = {
    onPay: vi.fn(),
    onPayAll: vi.fn(),
    onReceive: vi.fn(),
    onDelete: vi.fn(),
    onCloseMenu: vi.fn(),
    onShowDetails: vi.fn(),
    onDeletePayment: vi.fn(),
    onEdit: vi.fn(),
    onDuplicate: vi.fn()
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
      onToggleMenu={vi.fn()}
      {...handlers}
      {...extra}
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

  it("says how much a member was overpaid", () => {
    const over = { ...event, members: [member("m1", "Asha", 700)] };
    const { host } = show(false, { expanded: true, event: over });

    expect(host.querySelector(".cx-over")?.textContent).toContain("200");
    unmountAll();
    expect(show(false, { expanded: true }).host.querySelector(".cx-over")).toBeNull();
  });

  it("shows a member's payments and acts on the right one", async () => {
    const { onDeletePayment } = show(false, { expanded: true });

    await click(buttonNamed(`Receipt PDF for ₹200 paid on ${formatDate("2026-12-02")}`));
    await click(
      buttonNamed(`Delete payment of ₹200 paid on ${formatDate("2026-12-02")}`)
    );

    expect(exportPaymentReceipt).toHaveBeenCalledWith(
      event,
      event.members[1],
      event.members[1].payments[0]
    );
    expect(onDeletePayment).toHaveBeenCalledWith("e1", "m2", "p-m2");
  });

  it("asks for money back that I paid from my own pocket", async () => {
    const spent = walletTransaction({
      type: "expense",
      event,
      memberName: "Bala",
      paymentId: "p-m2",
      amount: 200,
      date: "2026-12-02",
      now: 1,
      id: "t1"
    });
    const { onReceive } = show(false, { transactions: [spent] });

    await click(buttonNamed("Payment received for Bala"));

    expect(onReceive).toHaveBeenCalledWith(event, event.members[1], "p-m2", 200);
  });

  it("lists three people owed and links to the rest", async () => {
    const crowd = {
      ...event,
      members: ["Asha", "Bala", "Chitra", "Devi"].map((name, i) =>
        member(`m${i}`, name, 0)
      )
    };
    const { onShowDetails } = show(false, { event: crowd });

    expect(buttonNamed("Record payment for Chitra")).toBeDefined();
    expect(buttonNamed("Record payment for Devi")).toBeUndefined();
    await click(buttonNamed("See everyone owed"));

    expect(onShowDetails).toHaveBeenCalledWith("e1");
  });

  it("runs the other menu actions on this event", async () => {
    const { onEdit, onDuplicate } = show(true);

    await click(buttonNamed("Edit"));
    await click(buttonNamed("Duplicate"));
    await click(buttonNamed("Event Receipt PDF"));
    await click(buttonNamed("Team List PDF"));

    expect(onEdit).toHaveBeenCalledWith(event);
    expect(onDuplicate).toHaveBeenCalledWith(event);
    expect(exportEventReceipt).toHaveBeenCalledWith(event);
    expect(exportEventTeamList).toHaveBeenCalledWith(event);
  });

  it("moves through the menu with arrows and closes it on Escape", () => {
    const { onCloseMenu } = show(true);
    const press = (key: string) =>
      document.activeElement?.dispatchEvent(
        new KeyboardEvent("keydown", { key, bubbles: true })
      );

    expect(document.activeElement?.textContent).toBe("Edit");
    press("ArrowUp");
    expect(document.activeElement?.textContent).toBe("Delete");
    press("Escape");

    expect(onCloseMenu).toHaveBeenCalled();
  });
});
