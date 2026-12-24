import { describe, expect, it } from "vitest";
import type { CashDistribution, DistributionMember, TeamMember } from "../../types";
import { memberOptionsFor, paymentsInEvents, totalsForEvents } from "./cashReportData";

function pay(amount: number, paidDate = "2026-12-10", referenceNote?: string) {
  return { id: `p${amount}`, amount, paidDate, referenceNote, createdAt: 1 };
}

function member(
  teamMemberId: string,
  memberName: string,
  allocatedAmount: number,
  payments: ReturnType<typeof pay>[] = []
): DistributionMember {
  return { id: `m-${teamMemberId}`, teamMemberId, memberName, allocatedAmount, payments };
}

function event(
  eventName: string,
  members: DistributionMember[],
  eventAttendedDate = "2026-12-05"
): CashDistribution {
  return {
    id: `e-${eventName}`,
    eventName,
    eventAttendedDate,
    members
  } as CashDistribution;
}

function person(id: string, name: string): TeamMember {
  return { id, name, createdAt: 1, updatedAt: 1 };
}

describe("totalsForEvents", () => {
  it("is zero for no events", () => {
    expect(totalsForEvents([])).toEqual({ allocated: 0, paid: 0, pending: 0 });
  });

  it("adds amounts across events without float dust", () => {
    const first = event("First", [member("a", "Asha", 0.1, [pay(0.1)])]);
    const second = event("Second", [member("b", "Bala", 0.2, [pay(0.2)])]);
    const third = event("Third", [member("c", "Chitra", 10.1), member("d", "Dev", 20.2)]);

    expect(totalsForEvents([first, second])).toEqual({
      allocated: 0.3,
      paid: 0.3,
      pending: 0
    });
    expect(totalsForEvents([third])).toEqual({
      allocated: 30.3,
      paid: 0,
      pending: 30.3
    });
    expect(totalsForEvents([first, second, third]).allocated).toBe(30.6);
  });

  it("adds what is allocated, paid and still pending for one event", () => {
    const wedding = event("Wedding", [
      member("a", "Asha", 1000, [pay(400)]),
      member("b", "Bala", 500)
    ]);

    expect(totalsForEvents([wedding])).toEqual({
      allocated: 1500,
      paid: 400,
      pending: 1100
    });
  });

  it("adds up across several events", () => {
    const first = event("Wedding", [
      member("a", "Asha", 1000, [pay(400)]),
      member("b", "Bala", 500)
    ]);
    const second = event("Reception", [member("c", "Chitra", 200, [pay(200)])]);

    expect(totalsForEvents([first, second])).toEqual({
      allocated: 1700,
      paid: 600,
      pending: 1100
    });
  });

  it("never lets an overpaid member make the pending total negative", () => {
    const overpaid = event("Wedding", [member("a", "Asha", 100, [pay(150)])]);

    expect(totalsForEvents([overpaid])).toEqual({
      allocated: 100,
      paid: 150,
      pending: 0
    });
  });
});

describe("paymentsInEvents", () => {
  it("is empty for no events or members who have not been paid", () => {
    expect(paymentsInEvents([])).toEqual([]);
    expect(paymentsInEvents([event("Wedding", [member("a", "Asha", 100)])])).toEqual([]);
  });

  it("lists every payment with its event and member, in order", () => {
    const wedding = event("Wedding", [
      member("a", "Asha", 1000, [pay(300, "2026-12-08", "UPI"), pay(200, "2026-12-09")]),
      member("b", "Bala", 500, [pay(500, "2026-12-10")])
    ]);
    const reception = event("Reception", [member("c", "Chitra", 200, [pay(200)])]);

    expect(paymentsInEvents([wedding, reception])).toEqual([
      {
        eventName: "Wedding",
        memberName: "Asha",
        amount: 300,
        paidDate: "2026-12-08",
        referenceNote: "UPI"
      },
      {
        eventName: "Wedding",
        memberName: "Asha",
        amount: 200,
        paidDate: "2026-12-09",
        referenceNote: ""
      },
      {
        eventName: "Wedding",
        memberName: "Bala",
        amount: 500,
        paidDate: "2026-12-10",
        referenceNote: ""
      },
      {
        eventName: "Reception",
        memberName: "Chitra",
        amount: 200,
        paidDate: "2026-12-10",
        referenceNote: ""
      }
    ]);
  });

  it("copes with an older member record that has no payments list", () => {
    const old = member("a", "Asha", 100);
    (old as { payments?: unknown }).payments = undefined;

    expect(paymentsInEvents([event("Wedding", [old])])).toEqual([]);
  });
});

describe("memberOptionsFor", () => {
  it("is empty when there is no team and no history", () => {
    expect(memberOptionsFor([], [])).toEqual([]);
  });

  it("lists the team sorted by name", () => {
    expect(memberOptionsFor([person("z", "Zoya"), person("a", "Asha")], [])).toEqual([
      { id: "a", name: "Asha" },
      { id: "z", name: "Zoya" }
    ]);
  });

  it("adds a removed person who still appears in event history", () => {
    const history = [event("Wedding", [member("gone", "Meena", 100)])];

    expect(memberOptionsFor([person("a", "Asha")], history)).toEqual([
      { id: "a", name: "Asha" },
      { id: "gone", name: "Meena" }
    ]);
  });

  it("keeps the current team name over the name saved in an old event", () => {
    const history = [event("Wedding", [member("a", "Asha (old name)", 100)])];

    expect(memberOptionsFor([person("a", "Asha")], history)).toEqual([
      { id: "a", name: "Asha" }
    ]);
  });

  it("lists a removed person once however many events they are in", () => {
    const history = [
      event("Wedding", [member("gone", "Meena", 100)]),
      event("Reception", [member("gone", "Meena", 200)])
    ];

    expect(memberOptionsFor([], history)).toEqual([{ id: "gone", name: "Meena" }]);
  });
});
