// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buttonNamed,
  click,
  render,
  type as typeInto,
  unmountAll
} from "../../testing/render";
import MyBills from "./MyBills";
import { exportMyBill } from "../../services/exports/myBillPdf";
import type { CashDistribution, MyBill } from "../../types";

vi.mock("../../services/exports/myBillPdf", () => ({ exportMyBill: vi.fn() }));

afterEach(unmountAll);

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

  it("has an empty state", () => {
    render(<MyBills distributions={[]} transactions={[]} bills={[]} onSave={vi.fn()} />);
    expect(document.body.textContent).toContain("No bills to show");
  });
});
