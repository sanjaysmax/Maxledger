import type { CashDistribution } from "../../types";
import { memberPaid, memberPending } from "./distributionMath";
import { formatDate, formatTime12 } from "../money/format";
import { addMoney } from "../money/money";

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

/**
 * One quoted CSV field. Typed text that starts like a formula (= + - @, tab or
 * return) gets a leading apostrophe so a spreadsheet never runs it.
 */
export function quotedCsvCell(value: string | number): string {
  const text = String(value);
  const safe = typeof value === "string" && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;

  return `"${safe.replace(/"/g, '""')}"`;
}

/** The CSV text, with the byte order mark Excel needs for non-English names. */
export function buildTeamListCsv(rows: TeamListRow[], includeAmounts: boolean): string {
  const lines = [
    teamListHeaders(includeAmounts),
    ...teamListRows(rows, includeAmounts)
  ].map(line => line.map(quotedCsvCell).join(","));

  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}

/* ---------- event-wise team list: each event with its own team ---------- */

/** Events in the order they were attended: date, then in time, then name. */
export function sortEventsForTeamList(events: CashDistribution[]): CashDistribution[] {
  return [...events].sort(
    (a, b) =>
      (a.eventAttendedDate || "").localeCompare(b.eventAttendedDate || "") ||
      (a.inTime || "").localeCompare(b.inTime || "") ||
      a.eventName.localeCompare(b.eventName)
  );
}

/** The details shown for one event, as label and value. A missing value is a dash. */
export function eventTeamDetails(event: CashDistribution): [string, string][] {
  return [
    ["Date", formatDate(event.eventAttendedDate)],
    ["In time", formatTime12(event.inTime) || "-"],
    ["Out time", formatTime12(event.outTime) || "-"],
    ["Client (sender)", event.clientName?.trim() || "-"],
    ["Location", event.location?.trim() || "-"]
  ];
}

export function eventTeamHeaders(includeAmounts: boolean): string[] {
  const base = [
    "Event",
    "Date",
    "Location",
    "Client (sender)",
    "In Time",
    "Out Time",
    "#",
    "Team Member"
  ];
  return includeAmounts ? [...base, "Allocated", "Paid", "Pending"] : base;
}

/**
 * Flat table rows for Excel and CSV: one row per person per event, with the
 * event details repeated so the sheet can be filtered. An event with nobody on
 * it still gets one row, with the team member cells empty.
 */
export function eventTeamRows(
  events: CashDistribution[],
  includeAmounts: boolean
): (string | number)[][] {
  const lines: (string | number)[][] = [];

  for (const event of sortEventsForTeamList(events)) {
    const front = [
      event.eventName,
      formatDate(event.eventAttendedDate),
      event.location?.trim() || "",
      event.clientName?.trim() || "",
      formatTime12(event.inTime),
      formatTime12(event.outTime)
    ];

    if (event.members.length === 0) {
      lines.push([...front, "", "", ...(includeAmounts ? ["", "", ""] : [])]);
      continue;
    }

    event.members.forEach((member, index) => {
      lines.push([
        ...front,
        index + 1,
        member.memberName,
        ...(includeAmounts
          ? [member.allocatedAmount, memberPaid(member), memberPending(member)]
          : [])
      ]);
    });
  }

  return lines;
}

/** The event-wise CSV text, with the byte order mark Excel needs for non-English names. */
export function buildEventTeamListCsv(
  events: CashDistribution[],
  includeAmounts: boolean
): string {
  const lines = [
    eventTeamHeaders(includeAmounts),
    ...eventTeamRows(events, includeAmounts)
  ].map(line => line.map(quotedCsvCell).join(","));

  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}
