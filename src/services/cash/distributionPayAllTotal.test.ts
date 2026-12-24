import { describe, expect, it } from "vitest";
import type { CashDistribution, DistributionMember } from "../../types";
import { eventPending, memberPending } from "./distributionMath";

const member = (id: string, allocatedAmount: number): DistributionMember => ({
  id,
  teamMemberId: id,
  memberName: id,
  allocatedAmount,
  payments: []
});

describe("Pay All total (N11)", () => {
  const event = {
    id: "e1",
    eventName: "E",
    eventAttendedDate: "2026-12-19",
    members: [member("a", 0.1), member("b", 0.2)]
  } as unknown as CashDistribution;

  it("a plain + adds float dust", () => {
    const plain = event.members.reduce((sum, m) => sum + memberPending(m), 0);
    expect(plain).not.toBe(0.3);
  });

  it("eventPending (used by Pay All) is exact", () => {
    expect(eventPending(event)).toBe(0.3);
  });
});
