import type { CashDistribution } from "../types";
import { memberPaid, memberPending } from "./distributionMath";
import { addMoney } from "./money";

/** One person across the chosen events. */
export interface TeamListRow {
  name: string;
  /** Number of the chosen events this person is on. */
  events: number;
  allocated: number;
  paid: number;
  pending: number;
}

/**
 * The team for a set of events: one row per person, A to Z.
 * A person is the same person when the team member id matches (the name is
 * used for old rows that have no id). An event counts once per person even if
 * the person was added twice.
 */
export function buildTeamList(events: CashDistribution[]): TeamListRow[] {
  const people = new Map<string, TeamListRow & { seen: Set<string> }>();

  for (const event of events) {
    for (const member of event.members) {
      const key = member.teamMemberId || member.memberName.trim().toLowerCase();
      const row = people.get(key) ?? {
        name: member.memberName,
        events: 0,
        allocated: 0,
        paid: 0,
        pending: 0,
        seen: new Set<string>()
      };

      if (!row.seen.has(event.id)) {
        row.seen.add(event.id);
        row.events += 1;
      }

      row.allocated = addMoney(row.allocated, member.allocatedAmount);
      row.paid = addMoney(row.paid, memberPaid(member));
      row.pending = addMoney(row.pending, memberPending(member));
      people.set(key, row);
    }
  }

  return [...people.values()]
    .map(({ seen: _seen, ...row }) => row)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function teamListHeaders(includeAmounts: boolean): string[] {
  return includeAmounts
    ? ["#", "Team Member", "Events", "Allocated", "Paid", "Pending"]
    : ["#", "Team Member", "Events"];
}

/** Table rows as numbers and text, in the order of `teamListHeaders`. */
export function teamListRows(
  rows: TeamListRow[],
  includeAmounts: boolean
): (string | number)[][] {
  return rows.map((row, index) =>
    includeAmounts
      ? [index + 1, row.name, row.events, row.allocated, row.paid, row.pending]
      : [index + 1, row.name, row.events]
  );
}

/** The CSV text, with the byte order mark Excel needs for non-English names. */
export function buildTeamListCsv(rows: TeamListRow[], includeAmounts: boolean): string {
  const escape = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;

  const lines = [teamListHeaders(includeAmounts), ...teamListRows(rows, includeAmounts)].map(
    line => line.map(escape).join(",")
  );

  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}
