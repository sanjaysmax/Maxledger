// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { buttonNamed, click, render, unmountAll } from "../../testing/render";
import type { PendingPayment } from "../../types";
import PendingCard from "./PendingCard";

afterEach(unmountAll);

const payment = (...amounts: number[]) =>
  ({
    id: "p1",
    customerName: "Asha",
    expectedAmount: 800,
    expectedDate: "",
    receipts: amounts.map((amount, index) => ({
      id: `r${index}`,
      amount,
      receivedDate: "2026-12-20",
      method: "Cash"
    }))
  }) as unknown as PendingPayment;

function show(item: PendingPayment) {
  const onReceive = vi.fn();
  const host = render(
    <PendingCard
      payment={item}
      today="2026-12-22"
      categories={[]}
      rise={false}
      onReceive={onReceive}
      onEdit={vi.fn()}
      onCancel={vi.fn()}
      onDelete={vi.fn()}
    />
  );
  return { host, onReceive };
}

describe("PendingCard", () => {
  it("shows how much more than expected was received", () => {
    const { host } = show(payment(500, 500));
    expect(host.querySelector(".pp-excess")?.textContent).toContain(
      "Received ₹200 more than expected"
    );
  });

  it("shows no warning when the amount received is exact", () => {
    const { host } = show(payment(500, 300));
    expect(host.querySelector(".pp-excess")).toBeNull();
    expect(buttonNamed("Record received for Asha")).toBeUndefined();
  });

  it("asks to record money for this payment", async () => {
    const { onReceive } = show(payment(500));
    await click(buttonNamed("Record received for Asha"));
    expect(onReceive).toHaveBeenCalledWith("p1");
  });
});
