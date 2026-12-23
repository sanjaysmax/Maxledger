import { useMemo, useState } from "react";
import type { ReportTab } from "../components/CashReports";
import { paymentsInEvents, totalsForEvents } from "../services/cashReportData";
import { memberPaid, memberPending } from "../services/distributionMath";
import { today } from "../services/format";
import { sumMoney } from "../services/money";
import {
  computePeriodRange,
  eventsInRange,
  type PeriodMode
} from "../services/periodRange";
import type { CashDistribution, TeamMember } from "../types";

/** Member and period reports under the event list. */
export function useCashReports({
  distributions,
  teamMembers
}: {
  distributions: CashDistribution[];
  teamMembers: TeamMember[];
}) {
  const [reportTab, setReportTab] = useState<ReportTab>("events");
  const [periodMode, setPeriodMode] = useState<PeriodMode>("monthly");
  const [selectedMonth, setSelectedMonth] = useState(today().slice(0, 7));
  const [selectedYear, setSelectedYear] = useState(today().slice(0, 4));
  const [selectedDay, setSelectedDay] = useState(today());
  const [customFrom, setCustomFrom] = useState(`${today().slice(0, 7)}-01`);
  const [customTo, setCustomTo] = useState(today());
  const [reportSearch, setReportSearch] = useState("");

  const periodRange = useMemo(
    () =>
      computePeriodRange(periodMode, {
        day: selectedDay,
        month: selectedMonth,
        year: selectedYear,
        from: customFrom,
        to: customTo
      }),
    [periodMode, selectedDay, selectedMonth, selectedYear, customFrom, customTo]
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
    member.name.toLowerCase().includes(reportSearch.toLowerCase())
  );

  return {
    reportTab,
    setReportTab,
    periodMode,
    setPeriodMode,
    selectedMonth,
    setSelectedMonth,
    selectedYear,
    setSelectedYear,
    selectedDay,
    setSelectedDay,
    customFrom,
    setCustomFrom,
    customTo,
    setCustomTo,
    reportSearch,
    setReportSearch,
    periodRange,
    periodEvents,
    periodPayments,
    periodSummary,
    yearOptions,
    memberReports,
    filteredMemberReports
  };
}
