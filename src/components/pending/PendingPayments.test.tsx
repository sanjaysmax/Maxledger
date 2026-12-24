// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buttonNamed, click, render, unmountAll } from "../../testing/render";
import type { PendingPayment } from "../../types";
import PendingPayments from "./PendingPayments";

const confirmAction = vi.hoisted(() => vi.fn());
vi.mock("../../services/ui/confirm", () => ({ confirmAction }));

beforeEach(() => {
  vi.resetAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(unmountAll);

const payment = (id: string, customerName: string, received = 0): PendingPayment => ({
  id,
  customerName,
  expectedAmount: 800,
  expectedDate: "",
  status: "pending",
  receipts: received
    ? [{ id: `r-${id}`, amount: received, receivedDate: "2026-12-20", method: "Cash" }]
    : [],
  createdAt: 1,
  updatedAt: 1
});

function show(payments: PendingPayment[]) {
  const props = {
    onChange: vi.fn(),
    onDelete: vi.fn(),
    onExportCsv: vi.fn()
  };
  render(
    <PendingPayments
      payments={payments}
      eventClients={[]}
      onCreateClient={vi.fn()}
      onReceive={vi.fn()}
      onEdit={vi.fn()}
      {...props}
    />
  );
  return props;
}

const search = (text: string) => {
  const input = document.querySelector<HTMLInputElement>(
    '[aria-label="Search pending payments"]'
  )!;
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  act(() => {
    set.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
};

describe("PendingPayments", () => {
  it("exports only the payments on screen", async () => {
    const { onExportCsv } = show([payment("a", "Asha"), payment("b", "Bala")]);

    search("bala");
    await click(buttonNamed("Export 1 shown payment to CSV"));

    expect(onExportCsv.mock.calls[0][0].map((item: PendingPayment) => item.id)).toEqual([
      "b"
    ]);
  });

  it("warns that deleting removes received income, and waits for a yes", async () => {
    confirmAction.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const { onDelete } = show([payment("a", "Asha", 300)]);

    await click(buttonNamed("Delete payment for Asha"));
    expect(confirmAction.mock.calls[0][0]).toContain("matching income entry");
    expect(onDelete).not.toHaveBeenCalled();

    await click(buttonNamed("Delete payment for Asha"));
    expect(onDelete).toHaveBeenCalledWith("a");
  });

  it("keeps the money already received when a payment is cancelled", async () => {
    confirmAction.mockResolvedValue(true);
    const { onChange } = show([payment("a", "Asha", 300)]);

    await click(buttonNamed("Cancel payment for Asha"));

    const [saved] = onChange.mock.calls[0][0] as PendingPayment[];
    expect(saved.status).toBe("cancelled");
    expect(saved.receipts).toHaveLength(1);
  });
});
