import { describe, expect, it } from "vitest";
import type { CashDistribution, DistributionMember } from "../../types";
import {
  buildEventTeamListCsv,
  buildTeamList,
  buildTeamListCsv,
  eventTeamHeaders,
  eventTeamRows,
  teamListHeaders
} from "./teamList";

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
    ? [
        {
          id: `p-${teamMemberId}-${paid}`,
          amount: paid,
          paidDate: "2026-11-05",
          createdAt: 1
        }
      ]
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
    expect(csv.startsWith('\uFEFF"#","Team Member","Events"')).toBe(true);
    expect(csv).toContain('"1","Asha ""A"", K","1"');
    expect(csv).not.toContain("Allocated");
  });

  it("adds the amount columns when asked", () => {
    const csv = buildTeamListCsv(rows, true);

    expect(csv).toContain('"Allocated","Paid","Pending"');
    expect(csv).toContain('"100","0","100"');
  });
});

describe("event-wise team list", () => {
  const events: CashDistribution[] = [
    {
      ...event("late", [member("t1", "Asha", 500)]),
      eventName: "Reception",
      eventAttendedDate: "2026-12-05",
      inTime: "17:00",
      outTime: "22:30",
      location: "Chennai",
      clientName: "Mr. Rao"
    },
    {
      ...event("early", [member("t2", "Ravi", 400, 100), member("t1", "Asha", 550)]),
      eventName: "Wedding",
      eventAttendedDate: "2026-12-01",
      inTime: "09:00",
      outTime: "18:30"
    },
    event("empty", [])
  ];

  it("lists events by date with details first and one row per person", () => {
    const rows = eventTeamRows(events, false);

    expect(eventTeamHeaders(false)).toEqual([
      "Event",
      "Date",
      "Location",
      "Client (sender)",
      "In Time",
      "Out Time",
      "#",
      "Team Member"
    ]);
    expect(rows.map(row => row[0])).toEqual([
      "Event empty",
      "Wedding",
      "Wedding",
      "Reception"
    ]);
    const reception = rows.find(row => row[0] === "Reception")!;
    expect(reception.slice(2, 8)).toEqual([
      "Chennai",
      "Mr. Rao",
      "5:00 PM",
      "10:30 PM",
      1,
      "Asha"
    ]);
  });

  it("keeps the in and out time for an event and leaves a missing client empty", () => {
    const wedding = eventTeamRows(events, false).find(row => row[0] === "Wedding")!;

    expect(wedding[3]).toBe("");
    expect(wedding[4]).toBe("9:00 AM");
    expect(wedding[5]).toBe("6:30 PM");
  });

  it("gives an event with nobody on it one row with empty team cells", () => {
    const empty = eventTeamRows(events, false).find(row => row[0] === "Event empty")!;

    expect(empty.slice(6)).toEqual(["", ""]);
  });

  it("adds allocated, paid and pending per person when asked", () => {
    const ravi = eventTeamRows(events, true).find(row => row[7] === "Ravi")!;

    expect(ravi.slice(8)).toEqual([400, 100, 300]);
  });

  it("builds a CSV with the event columns and no amounts by default", () => {
    const csv = buildEventTeamListCsv(events, false);

    expect(csv.startsWith('\uFEFF"Event","Date"')).toBe(true);
    expect(csv).toContain('"Client (sender)","In Time","Out Time"');
    expect(csv).toContain('"Reception"');
    expect(csv).not.toContain("Allocated");
  });
});
