import { useMemo } from "react";
import {
  exportCashDistributionExcel,
  exportTeamListExcel
} from "../../services/exports/excel";
import {
  exportCSV,
  exportPDF,
  exportTeamListCsv,
  exportTeamListPdf
} from "../../services/exports/cashFileExports";
import { memberOptionsFor } from "../../services/cash/cashReportData";
import {
  scopeEventsInPeriod,
  type ExportScopeMode,
  type ScopedExport
} from "../../services/cash/cashExportScope";
import { today } from "../../services/money/format";
import {
  computePeriodRange,
  type PeriodMode,
  type PeriodValues
} from "../../services/dates/periodRange";
import { buildTeamList } from "../../services/cash/teamList";
import { showToast } from "../../services/ui/toast";
import type { CashDistribution, TeamMember } from "../../types";
import { useFields, type SetField } from "./useFields";

interface ExportChoices {
  mode: ExportScopeMode;
  /** What is downloaded: the event details, or the team list. */
  content: "events" | "team";
  teamAmounts: boolean;
  /**
   * "All" exports every date; the others narrow to that period. It is separate from
   * the Period Summary, so changing it never moves that.
   */
  periodChoice: "all" | PeriodMode;
  day: string;
  month: string;
  year: string;
  from: string;
  to: string;
  categories: string[];
  memberId: string;
  clients: string[];
}

const startingChoices = (): ExportChoices => ({
  mode: "all",
  content: "events",
  teamAmounts: false,
  periodChoice: "all",
  day: today(),
  month: today().slice(0, 7),
  year: today().slice(0, 4),
  from: `${today().slice(0, 7)}-01`,
  to: today(),
  categories: [],
  memberId: "",
  clients: []
});

/** What the Export card may use. */
export interface CashExporter {
  choices: ExportChoices;
  set: SetField<ExportChoices>;
  memberOptions: ReturnType<typeof memberOptionsFor>;
  selection: ScopedExport;
  teamCount: number;
  periodInvalid: boolean;
  needsChoice: boolean;
  runExport: (kind: "excel" | "pdf" | "csv") => void;
}

/** The Export card: what to include, and running the download. */
export function useCashExport({
  distributions,
  teamMembers
}: {
  distributions: CashDistribution[];
  teamMembers: TeamMember[];
}): CashExporter {
  const [choices, set] = useFields(startingChoices);
  const { mode, content, teamAmounts, periodChoice } = choices;
  const { categories, memberId, clients } = choices;
  const periodMode: PeriodMode = periodChoice === "all" ? "monthly" : periodChoice;

  // People who can be picked for a member export: the current team plus
  // anyone who still appears in event history after being removed.
  const memberOptions = useMemo(
    () => memberOptionsFor(teamMembers, distributions),
    [teamMembers, distributions]
  );

  const periodRange = useMemo(() => {
    const values: PeriodValues = {
      day: choices.day,
      month: choices.month,
      year: choices.year,
      from: choices.from,
      to: choices.to
    };

    return computePeriodRange(periodMode, values);
  }, [periodMode, choices.day, choices.month, choices.year, choices.from, choices.to]);

  const selection = useMemo(
    () =>
      scopeEventsInPeriod(
        distributions,
        {
          mode,
          category: "",
          categories,
          memberId,
          clients,
          memberName: memberOptions.find(person => person.id === memberId)?.name
        },
        periodChoice === "all" ? null : periodRange
      ),
    [
      distributions,
      mode,
      periodChoice,
      periodRange,
      categories,
      memberId,
      clients,
      memberOptions
    ]
  );

  const teamCount = useMemo(() => buildTeamList(selection.events).length, [selection]);

  const periodInvalid = periodChoice !== "all" && periodRange.invalid;

  const needsChoice =
    (mode === "category" && categories.length === 0) ||
    (mode === "member" && !memberId) ||
    (mode === "client" && clients.length === 0) ||
    periodInvalid;

  function runExport(kind: "excel" | "pdf" | "csv") {
    if (needsChoice) {
      showToast(
        periodInvalid
          ? `Choose a valid ${periodChoice === "custom" ? "date range" : "period"} to export.`
          : mode === "category"
            ? "Pick at least one category to export."
            : mode === "client"
              ? "Pick at least one client to export."
              : "Pick a team member to export."
      );
      return;
    }

    if (selection.events.length === 0) {
      showToast("No events match this selection.");
      return;
    }

    const { events, label } = selection;

    if (content === "team") {
      if (teamCount === 0) {
        showToast("No team members in this selection.");
        return;
      }

      if (kind === "excel") {
        void exportTeamListExcel(events, label, teamAmounts);
      } else if (kind === "pdf") {
        void exportTeamListPdf(events, label, teamAmounts);
      } else {
        void exportTeamListCsv(events, label, teamAmounts);
      }

      return;
    }

    if (kind === "excel") {
      void exportCashDistributionExcel(events, label);
    } else if (kind === "pdf") {
      void exportPDF(events, label);
    } else {
      void exportCSV(events, label);
    }
  }

  return {
    choices,
    set,
    memberOptions,
    selection,
    teamCount,
    periodInvalid,
    needsChoice,
    runExport
  };
}
