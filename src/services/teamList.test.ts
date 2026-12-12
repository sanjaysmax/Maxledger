import { describe, expect, it } from "vitest";
import type { CashDistribution, DistributionMember } from "../types";
import { buildTeamList, buildTeamListCsv, teamListHeaders } from "./teamList";

const member = (
  teamMemberId: string,
  memberName: string,
  allocatedAmount: number,
  paid = 0
): DistributionMember => ({
  id: `${teamMemberId}-${allocatedAmount}`,
  teamMemberId,
  memberName,
  allocatedAmount,
  payments: paid
    ? [{ id: `p-${teamMemberId}-${paid}`, amount: paid, paidDate: "2026-11-05", createdAt: 1 }]
    : []
});

const event = (id: string, members: DistributionMember[]): CashDistribution => ({
  id,
  eventName: `Event ${id}`,
  eventAttendedDate: "2026-11-02",
  members,
  createdAt: 1,
  updatedAt: 1
});

describe("buildTeamList", () => {
  const events = [
    event("e1", [member("t2", "Ravi", 2500, 1000), member("t1", "Asha", 1500, 1500)]),
    event("e2", [member("t1", "Asha", 0.1), member("t1", "Asha", 0.2)])
  ];

  it("gives one row per person, A to Z, counting each event once", () => {
    const rows = buildTeamList(events);

    expect(rows.map(row => row.name)).toEqual(["Asha", "Ravi"]);
    expect(rows[0].events).toBe(2);
    expect(rows[1].events).toBe(1);
  });

  it("adds allocated, paid and pending without float drift", () => {
    const [asha, ravi] = buildTeamList(events);

    expect(asha.allocated).toBe(1500.3);
    expect(asha.paid).toBe(1500);
    expect(asha.pending).toBe(0.3);
    expect(ravi.pending).toBe(1500);
  });

  it("is empty for no events", () => {
    expect(buildTeamList([])).toEqual([]);
  });
});

describe("buildTeamListCsv", () => {
  const rows = buildTeamList([event("e1", [member("t1", 'Asha "A", K', 100)])]);

  it("names only by default columns, with the Excel marker and escaped quotes", () => {
    const csv = buildTeamListCsv(rows, false);

    expect(teamListHeaders(false)).toEqual(["#", "Team Member", "Events"]);
    expect(csv.startsWith("\uFEFF\"#\",\"Team Member\",\"Events\"")).toBe(true);
    expect(csv).toContain('"1","Asha ""A"", K","1"');
    expect(csv).not.toContain("Allocated");
  });

  it("adds the amount columns when asked", () => {
    const csv = buildTeamListCsv(rows, true);

    expect(csv).toContain('"Allocated","Paid","Pending"');
    expect(csv).toContain('"100","0","100"');
  });
});
