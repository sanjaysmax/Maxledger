import { useMemo } from "react";
import type { ReportTab } from "../../components/cash/CashReports";
import {
  paymentsInEvents,
  totalsForEvents,
  type EventTotals,
  type ReportPayment
} from "../../services/cash/cashReportData";
import { memberPaid, memberPending } from "../../services/cash/distributionMath";
import { today } from "../../services/money/format";
import { sumMoney } from "../../services/money/money";
import {
  computePeriodRange,
  eventsInRange,
  type PeriodMode,
  type PeriodRange
} from "../../services/dates/periodRange";
import type { CashDistribution, TeamMember } from "../../types";
import { useFields, type SetField } from "./useFields";

const startingChoices = () => ({
  tab: "events" as ReportTab,
  periodMode: "monthly" as PeriodMode,
  month: today().slice(0, 7),
  year: today().slice(0, 4),
  day: today(),
  from: `${today().slice(0, 7)}-01`,
  to: today(),
  search: ""
});

type ReportChoices = ReturnType<typeof startingChoices>;

/** One person's totals and the events behind them. */
export type MemberReport = TeamMember &
  EventTotals & {
    rows: (EventTotals & { event: string; date: string })[];
    eventCount: number;
  };

/** What the report screens may use. */
export interface CashReportsState {
  choices: ReportChoices;
  set: SetField<ReportChoices>;
  periodRange: PeriodRange;
  periodSummary: EventTotals & { eventCount: number };
  periodPayments: ReportPayment[];
  yearOptions: string[];
  filteredMemberReports: MemberReport[];
}

/** Member and period reports under the event list. */
export function useCashReports({
  distributions,
  teamMembers
}: {
  distributions: CashDistribution[];
  teamMembers: TeamMember[];
}): CashReportsState {
  const [choices, set] = useFields(startingChoices);
  const { periodMode, search } = choices;

  const periodRange = useMemo(
    () =>
      computePeriodRange(periodMode, {
        day: choices.day,
        month: choices.month,
        year: choices.year,
        from: choices.from,
        to: choices.to
      }),
    [periodMode, choices.day, choices.month, choices.year, choices.from, choices.to]
  );

  const periodEvents = useMemo(
    () => eventsInRange(distributions, periodRange),
    [distributions, periodRange]
  );

  const periodPayments = useMemo(() => paymentsInEvents(periodEvents), [periodEvents]);

  const periodSummary = useMemo(
    () => ({ ...totalsForEvents(periodEvents), eventCount: periodEvents.length }),
    [periodEvents]
  );

  const yearOptions = useMemo(() => {
    const years = new Set<string>([today().slice(0, 4)]);

    distributions.forEach(event => {
      if (event.eventAttendedDate) {
        years.add(event.eventAttendedDate.slice(0, 4));
      }

      event.members.forEach(member => {
        (member.payments || []).forEach(payment => {
          if (payment.paidDate) {
            years.add(payment.paidDate.slice(0, 4));
          }
        });
      });
    });

    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [distributions]);

  const memberReports = useMemo(
    () =>
      teamMembers.map(person => {
        const rows = distributions.flatMap(event =>
          event.members
            .filter(member => member.teamMemberId === person.id)
            .map(member => ({
              event: event.eventName,
              date: event.eventAttendedDate,
              allocated: member.allocatedAmount,
              paid: memberPaid(member),
              pending: memberPending(member)
            }))
        );

        return {
          ...person,
          rows,
          eventCount: rows.length,
          allocated: sumMoney(rows.map(row => row.allocated)),
          paid: sumMoney(rows.map(row => row.paid)),
          pending: sumMoney(rows.map(row => row.pending))
        };
      }),
    [teamMembers, distributions]
  );

  const filteredMemberReports = memberReports.filter(member =>
    member.name.toLowerCase().includes(search.toLowerCase())
  );

  return {
    choices,
    set,
    periodRange,
    periodSummary,
    periodPayments,
    yearOptions,
    filteredMemberReports
  };
}
