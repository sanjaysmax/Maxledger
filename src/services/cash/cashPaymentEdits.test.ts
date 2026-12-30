import { describe, expect, it } from "vitest";
import type { CashDistribution, DistributionMember } from "../../types";
import { paymentAmountMessage, planRecordPayment } from "./cashPaymentEdits";

const member = (
  id: string,
  allocatedAmount: number,
  paid: number[] = []
): DistributionMember => ({
  id,
  teamMemberId: `t-${id}`,
  memberName: `Member ${id}`,
  allocatedAmount,
  payments: paid.map((amount, index) => ({
    id: `p-${id}-${index}`,
    amount,
    paidDate: "2026-12-01",
    createdAt: 1
  }))
});

const event = (id: string, members: DistributionMember[]): CashDistribution => ({
  id,
  eventName: `Event ${id}`,
  eventAttendedDate: "2026-12-01",
  members,
  createdAt: 1,
  updatedAt: 1
});

const sample = () => [
  event("e1", [member("m1", 1000, [300]), member("m2", 500)]),
  event("e2", [member("m3", 200)])
];

const input = (overrides: Partial<Parameters<typeof planRecordPayment>[0]> = {}) => ({
  distributions: sample(),
  eventId: "e1",
  memberId: "m1",
  rawAmount: "250.5",
  paidDate: "2026-12-19",
  today: "2026-12-30",
  note: "  UPI ref 42  ",
  now: 777,
  id: "new-payment",
  ...overrides
});

describe("planRecordPayment", () => {
  it("adds the payment to that member only and stamps the event", () => {
    const plan = planRecordPayment(input());

    expect(plan.kind).toBe("saved");
    if (plan.kind !== "saved") return;

    const [first, second] = plan.distributions;

    expect(first.updatedAt).toBe(777);
    expect(first.members[0].payments).toEqual([
      { id: "p-m1-0", amount: 300, paidDate: "2026-12-01", createdAt: 1 },
      {
        id: "new-payment",
        amount: 250.5,
        paidDate: "2026-12-19",
        referenceNote: "UPI ref 42",
        createdAt: 777
      }
    ]);
    expect(first.members[1]).toEqual(sample()[0].members[1]);
    expect(second).toEqual(sample()[1]);
  });

  it("leaves the reference note out when it is only spaces", () => {
    const plan = planRecordPayment(input({ note: "   " }));

    expect(plan.kind).toBe("saved");
    if (plan.kind !== "saved") return;

    expect(plan.distributions[0].members[0].payments[1].referenceNote).toBeUndefined();
  });

  it("accepts a payment equal to the pending amount", () => {
    expect(planRecordPayment(input({ rawAmount: "700" })).kind).toBe("saved");
  });

  it("refuses a payment above the pending amount and shows the message", () => {
    const plan = planRecordPayment(input({ rawAmount: "700.01" }));

    expect(plan.kind).toBe("invalid");
    if (plan.kind !== "invalid") return;

    expect(plan.message).toContain("Payment cannot exceed the pending amount");
  });

  it("refuses text, empty and zero amounts", () => {
    for (const rawAmount of ["", "abc", "0", "-5"]) {
      const plan = planRecordPayment(input({ rawAmount }));

      expect(plan).toEqual({
        kind: "invalid",
        message: "Enter a valid payment amount."
      });
    }
  });

  it("accepts today as the payment date", () => {
    expect(planRecordPayment(input({ paidDate: "2026-12-30" })).kind).toBe("saved");
  });

  it("refuses a blank, impossible or future payment date", () => {
    for (const paidDate of ["", "2026-02-31", "2026-12-31", "2027-01-15"]) {
      expect(planRecordPayment(input({ paidDate }))).toEqual({
        kind: "invalid-date",
        message: "Choose the payment date. It cannot be in the future."
      });
    }
  });

  it("does nothing when the event or the member is gone", () => {
    expect(planRecordPayment(input({ eventId: "nope" }))).toEqual({ kind: "missing" });
    expect(planRecordPayment(input({ memberId: "nope" }))).toEqual({ kind: "missing" });
    // m3 belongs to e2, not e1
    expect(planRecordPayment(input({ memberId: "m3" }))).toEqual({ kind: "missing" });
  });

  it("does not change the list it was given", () => {
    const list = sample();
    planRecordPayment(input({ distributions: list }));

    expect(list).toEqual(sample());
  });
});

describe("paymentAmountMessage", () => {
  it("is empty for an amount that fits the pending amount", () => {
    expect(paymentAmountMessage(sample(), "e1", "m1", "700")).toBe("");
  });

  it("says when the amount is above what is pending for that member", () => {
    expect(paymentAmountMessage(sample(), "e1", "m2", "500.01")).toContain(
      "Payment cannot exceed the pending amount"
    );
  });

  it("checks only that the amount is valid when the member cannot be found", () => {
    expect(paymentAmountMessage(sample(), "e1", "nope", "99999")).toBe("");
    expect(paymentAmountMessage(sample(), "e1", "nope", "abc")).toBe(
      "Enter a valid payment amount."
    );
  });
});
