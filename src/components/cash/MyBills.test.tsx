// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buttonNamed,
  click,
  render,
  type as typeInto,
  unmountAll
} from "../../testing/render";
import MyBills, { forgetUnsavedBills } from "./MyBills";
import { exportMyBill } from "../../services/exports/myBillPdf";
import type { CashDistribution, MyBill, PendingPayment } from "../../types";

vi.mock("../../services/exports/myBillPdf", () => ({ exportMyBill: vi.fn() }));

afterEach(() => {
  unmountAll();
  forgetUnsavedBills();
});

const event = (id: string, paid: number): CashDistribution => ({
  id,
  eventName: `Event ${id}`,
  eventAttendedDate: "2026-12-01",
  clientName: "Asha",
  createdAt: 1,
  updatedAt: 1,
  members: [
    {
      id: `m-${id}`,
      teamMemberId: "t1",
      memberName: "Ravi",
      allocatedAmount: 500,
      payments: paid
        ? [{ id: "p", amount: paid, paidDate: "2026-12-02", createdAt: 1 }]
        : []
    }
  ]
});

const field = (label: string) =>
  document.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`) ??
  Array.from(document.querySelectorAll("label"))
    .find(item => item.textContent === label)
    ?.querySelector("input");
const enter = (label: string, value: string) => typeInto(field(label), value);
const titles = () =>
  Array.from(document.querySelectorAll("summary strong"), item => item.textContent);

describe("MyBills screen", () => {
  it("lists unsettled events only, with blank amounts", () => {
    render(
      <MyBills
        distributions={[event("open", 0), event("done", 500)]}
        transactions={[]}
        bills={[]}
        onSave={vi.fn()}
      />
    );

    expect(titles()).toEqual(["Event open"]);
    expect(field("My payment")?.value).toBe("");
  });

  it("totals, saves without touching the event, and shows the edit on reopening", async () => {
    const source = event("open", 0);
    const before = structuredClone(source);
    const onSave = vi.fn<(bill: MyBill) => void>();
    const view = (bills: MyBill[]) => (
      <MyBills distributions={[source]} transactions={[]} bills={bills} onSave={onSave} />
    );
    render(view([]));

    enter("My payment", "100.10");
    enter("Member 1 amount", "200.20");
    enter("Location", "Chennai");
    expect(document.querySelector(".mb-total")?.textContent).toContain("₹300.3");
    await click(buttonNamed("Save bill"));

    const saved = onSave.mock.calls[0][0];
    expect(saved).toMatchObject({
      id: "open",
      location: "Chennai",
      myAmount: 100.1,
      members: [{ id: "m-open", amount: 200.2 }]
    });
    expect(saved.eventName).toBeUndefined();
    expect(source).toEqual(before);

    unmountAll();
    render(view([saved]));
    expect(field("Location")?.value).toBe("Chennai");
  });

  it("blocks a bad amount", () => {
    render(
      <MyBills
        distributions={[event("open", 0)]}
        transactions={[]}
        bills={[]}
        onSave={vi.fn()}
      />
    );

    enter("My payment", "-5");
    expect(document.querySelector("[role=alert]")).toBeTruthy();
    expect(buttonNamed("Save bill")?.disabled).toBe(true);
  });

  it("rejects more than two decimals instead of rounding them", () => {
    render(
      <MyBills
        distributions={[event("open", 0)]}
        transactions={[]}
        bills={[]}
        onSave={vi.fn()}
      />
    );

    enter("My payment", "1.234");
    expect(document.querySelector("[role=alert]")).toBeTruthy();
    expect(document.querySelector(".mb-total strong")?.textContent).toBe("₹0");
    expect(buttonNamed("Save bill")?.disabled).toBe(true);

    enter("My payment", "1.23");
    expect(document.querySelector("[role=alert]")).toBeNull();
  });

  it("keeps the card title while the event name box is empty", () => {
    render(
      <MyBills
        distributions={[event("open", 0)]}
        transactions={[]}
        bills={[]}
        onSave={vi.fn()}
      />
    );

    enter("Event name", "");
    expect(titles()).toEqual(["Event open"]);
  });

  it("exports the event's text for a cleared box, without saving", async () => {
    const onSave = vi.fn();
    render(
      <MyBills
        distributions={[event("open", 0)]}
        transactions={[]}
        bills={[]}
        onSave={onSave}
      />
    );

    enter("Client name", "");
    enter("My payment", "50");
    await click(buttonNamed("Export PDF"));

    expect(vi.mocked(exportMyBill)).toHaveBeenCalledWith(
      expect.objectContaining({ clientName: "Asha", myAmount: "50" })
    );
    expect(onSave).not.toHaveBeenCalled();
  });

  it("keeps unsaved typing when the screen is left and reopened", async () => {
    const view = () => (
      <MyBills
        distributions={[event("open", 0)]}
        transactions={[]}
        bills={[]}
        onSave={vi.fn()}
      />
    );
    render(view());
    enter("My payment", "75");
    unmountAll();
    render(view());

    expect(field("My payment")?.value).toBe("75");
    expect(document.querySelector(".mb-unsaved")).toBeTruthy();

    await click(buttonNamed("Save bill"));
    expect(document.querySelector(".mb-unsaved")).toBeNull();
  });

  it("shows the count, saved total and status, and searches", () => {
    render(
      <MyBills
        distributions={[event("open", 0), event("next", 0)]}
        transactions={[]}
        bills={[{ id: "open", myAmount: 100, members: [], createdAt: 1, updatedAt: 1 }]}
        onSave={vi.fn()}
      />
    );
    const overview = () => document.querySelector(".mb-overview")?.textContent;

    expect(overview()).toContain("2 bills");
    expect(overview()).toContain("₹100");
    expect(document.querySelector(".mb-saved")).toBeTruthy();
    expect(document.querySelector(".mb-blank")).toBeTruthy();

    typeInto(document.querySelector("input[type=search]"), "NEXT");
    expect(titles()).toEqual(["Event next"]);
    expect(overview()).toContain("1 of 2 bills");

    typeInto(document.querySelector("input[type=search]"), "zzz");
    expect(document.body.textContent).toContain("No open bills match your filters.");
  });

  it("fills a member's allocated amount with one tap, saving nothing", async () => {
    const onSave = vi.fn();
    render(
      <MyBills
        distributions={[event("open", 0)]}
        transactions={[]}
        bills={[]}
        onSave={onSave}
      />
    );

    await click(buttonNamed("Fill member 1 with ₹500"));
    expect(field("Member 1 amount")?.value).toBe("500");
    expect(document.querySelector(".mb-fill")).toBeNull();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("puts Export first, closed", () => {
    render(
      <MyBills
        distributions={[event("open", 0)]}
        transactions={[]}
        bills={[]}
        onSave={vi.fn()}
      />
    );

    const first = document.querySelector(".mb-list")?.firstElementChild;
    expect(first?.id).toBe("cash-export");
    expect((first as HTMLDetailsElement).open).toBe(false);
  });

  it("keeps a saved bill under Settled once the event is paid", () => {
    render(
      <MyBills
        distributions={[event("done", 500), event("never", 500)]}
        transactions={[]}
        bills={[{ id: "done", members: [], createdAt: 1, updatedAt: 1 }]}
        onSave={vi.fn()}
      />
    );

    expect(document.querySelector(".mb-settled summary")?.textContent).toBe(
      "Settled (1)"
    );
    expect(titles()).toEqual(["Event done"]);
  });

  it("adds only unlinked pending payments that still have money due", async () => {
    const payment = (
      id: string,
      extra: Partial<PendingPayment> = {}
    ): PendingPayment => ({
      id,
      customerName: `Customer ${id}`,
      expectedAmount: 1000,
      expectedDate: "",
      status: "pending",
      receipts: [],
      createdAt: 1,
      updatedAt: 1,
      ...extra
    });
    const receipt = (amount: number) => [
      { id: "r", amount, receivedDate: "2026-12-02", method: "Cash", createdAt: 1 }
    ];
    render(
      <MyBills
        distributions={[event("done", 500)]}
        transactions={[]}
        bills={[]}
        payments={[
          payment("free", { receipts: receipt(400) }),
          payment("orphan", { distributionId: "deleted" }),
          payment("linked", { distributionId: "done" }),
          payment("paid", { receipts: receipt(1000) }),
          payment("cancelled", { status: "cancelled" })
        ]}
        onSave={vi.fn()}
      />
    );

    expect(titles()).toEqual([]);
    expect(
      Array.from(document.querySelectorAll(".mb-pending strong"), n => n.textContent)
    ).toEqual(["Customer free", "Customer orphan"]);
    expect(document.body.textContent).toContain("Still due ₹1,600");
    expect(document.body.textContent).toContain("and 2 pending payments");

    await click(buttonNamed("Event bills"));
    expect(document.querySelector(".mb-pending")).toBeNull();
  });

  it("has an empty state", () => {
    render(<MyBills distributions={[]} transactions={[]} bills={[]} onSave={vi.fn()} />);
    expect(document.body.textContent).toContain("No bills to show");
  });
});
