import { describe, expect, it } from "vitest";
import type { CashDistribution, DistributionMember } from "../../types";
import { eventToFormValues, planSaveEvent } from "../cash/cashEventEdits";
import { mergeCashDistributions } from "./dataMerge";
import { validateAppData } from "./restore";

const member = (id: string, extra: Partial<DistributionMember> = {}) => ({
  id,
  teamMemberId: `t${id}`,
  memberName: id,
  allocatedAmount: 1000,
  payments: [],
  ...extra
});

const event = (updatedAt: number, members: DistributionMember[]): CashDistribution => ({
  id: "e",
  eventName: "Wedding",
  eventAttendedDate: "2026-12-01",
  createdAt: 1,
  updatedAt,
  members
});

const base = event(1, [member("a"), member("b")]);

/** Saves the event form on one phone with one member's amount changed. */
function edit(from: CashDistribution, id: string, amount: string, now: number) {
  const form = eventToFormValues(from, "2026-12-01");
  form.amounts[`t${id}`] = amount;

  const plan = planSaveEvent({
    form,
    editingId: "e",
    distributions: [from],
    teamMembers: [],
    categoryChoices: [],
    now,
    makeId: () => "new"
  });

  if (plan.kind !== "saved") throw new Error(plan.message);

  return plan.distributions[0];
}

const amounts = (local: CashDistribution, cloud: CashDistribution) =>
  mergeCashDistributions([local], [cloud])[0].members.map(m => m.allocatedAmount);

describe("two phones editing one event", () => {
  it("stamps only the member whose amount changed", () => {
    const saved = edit(base, "a", "1500", 100);

    expect(saved.members.map(m => m.updatedAt)).toEqual([100, undefined]);
  });

  it("keeps each phone's member change, whichever side merges", () => {
    const phoneA = edit(base, "a", "1500", 100);
    const phoneB = edit(base, "b", "2000", 200);

    expect(amounts(phoneA, phoneB)).toEqual([1500, 2000]);
    expect(amounts(phoneB, phoneA)).toEqual([1500, 2000]);
  });

  it("takes the later change when both change the same member", () => {
    const phoneA = edit(base, "a", "1500", 200);
    const phoneB = edit(base, "a", "1800", 100);

    expect(amounts(phoneA, phoneB)).toEqual([1500, 1000]);
    expect(amounts(phoneB, phoneA)).toEqual([1500, 1000]);
  });

  it("follows the newer event when neither member copy has a time", () => {
    const older = event(10, [member("a")]);
    const newer = event(20, [member("a", { allocatedAmount: 700 })]);

    expect(amounts(older, newer)).toEqual([700]);
    expect(amounts(newer, older)).toEqual([700]);
  });

  it("keeps the member time through a restore", () => {
    const result = validateAppData({
      transactions: [],
      pendingPayments: [],
      categories: [],
      accounts: [],
      cashDistributions: [event(5, [member("a", { updatedAt: 5 })])]
    });

    expect(JSON.stringify(result)).toContain('"payments":[],"updatedAt":5');
  });
});

// MAX-AUDIT-101: a phone that has not synced edits the event after the delete.
describe("a member deleted on one phone", () => {
  it("stays deleted when the stale copy is the newer one", () => {
    const deleted = event(100, [member("a")]);
    const stale = edit(base, "a", "1500", 200);
    const ids = new Set(["b"]);

    for (const [local, cloud] of [
      [deleted, stale],
      [stale, deleted]
    ]) {
      const [merged] = mergeCashDistributions([local], [cloud], ids);

      expect(merged.members.map(m => m.id)).toEqual(["a"]);
      expect(merged.members[0].allocatedAmount).toBe(1500);
    }
  });
});
