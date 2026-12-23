import { useMemo, useState } from "react";
import { exportCashDistributionExcel, exportTeamListExcel } from "../services/excel";
import {
  exportCSV,
  exportPDF,
  exportTeamListCsv,
  exportTeamListPdf
} from "../services/cashFileExports";
import { memberOptionsFor } from "../services/cashReportData";
import { scopeEventsInPeriod, type ExportScopeMode } from "../services/cashExportScope";
import { today } from "../services/format";
import {
  computePeriodRange,
  type PeriodMode,
  type PeriodValues
} from "../services/periodRange";
import { buildTeamList } from "../services/teamList";
import { showToast } from "../services/toast";
import type { CashDistribution, TeamMember } from "../types";

/** The Export card: what to include, and running the download. */
export function useCashExport({
  distributions,
  teamMembers
}: {
  distributions: CashDistribution[];
  teamMembers: TeamMember[];
}) {
  const [exportMode, setExportMode] = useState<ExportScopeMode>("all");
  // What the Export card downloads: the event details, or the team list.
  const [exportContent, setExportContent] = useState<"events" | "team">("events");
  const [exportTeamAmounts, setExportTeamAmounts] = useState(false);
  // "By period" export: its own Day / Month / Year / Custom range choice, so
  // changing it never moves the Period Summary above.
  // "all" exports every date; the other choices narrow the export to that period.
  const [exportPeriodChoice, setExportPeriodChoice] = useState<"all" | PeriodMode>("all");
  const exportPeriodMode: PeriodMode =
    exportPeriodChoice === "all" ? "monthly" : exportPeriodChoice;
  const [exportDay, setExportDay] = useState(today());
  const [exportMonth, setExportMonth] = useState(today().slice(0, 7));
  const [exportYear, setExportYear] = useState(today().slice(0, 4));
  const [exportFrom, setExportFrom] = useState(`${today().slice(0, 7)}-01`);
  const [exportTo, setExportTo] = useState(today());
  const [exportCategories, setExportCategories] = useState<string[]>([]);
  const [exportMemberId, setExportMemberId] = useState("");
  const [exportClients, setExportClients] = useState<string[]>([]);

  // People who can be picked for a member export: the current team plus
  // anyone who still appears in event history after being removed.
  const exportMemberOptions = useMemo(
    () => memberOptionsFor(teamMembers, distributions),
    [teamMembers, distributions]
  );

  const exportPeriodValues = useMemo<PeriodValues>(
    () => ({
      day: exportDay,
      month: exportMonth,
      year: exportYear,
      from: exportFrom,
      to: exportTo
    }),
    [exportDay, exportMonth, exportYear, exportFrom, exportTo]
  );

  const exportPeriodRange = useMemo(
    () => computePeriodRange(exportPeriodMode, exportPeriodValues),
    [exportPeriodMode, exportPeriodValues]
  );

  const exportSelection = useMemo(
    () =>
      scopeEventsInPeriod(
        distributions,
        {
          mode: exportMode,
          category: "",
          categories: exportCategories,
          memberId: exportMemberId,
          clients: exportClients,
          memberName: exportMemberOptions.find(person => person.id === exportMemberId)
            ?.name
        },
        exportPeriodChoice === "all" ? null : exportPeriodRange
      ),
    [
      distributions,
      exportMode,
      exportPeriodChoice,
      exportPeriodRange,
      exportCategories,
      exportMemberId,
      exportClients,
      exportMemberOptions
    ]
  );

  const exportTeamCount = useMemo(
    () => buildTeamList(exportSelection.events).length,
    [exportSelection]
  );

  const exportPeriodInvalid = exportPeriodChoice !== "all" && exportPeriodRange.invalid;

  const exportNeedsChoice =
    (exportMode === "category" && exportCategories.length === 0) ||
    (exportMode === "member" && !exportMemberId) ||
    (exportMode === "client" && exportClients.length === 0) ||
    exportPeriodInvalid;

  function runExport(kind: "excel" | "pdf" | "csv") {
    if (exportNeedsChoice) {
      showToast(
        exportPeriodInvalid
          ? `Choose a valid ${exportPeriodChoice === "custom" ? "date range" : "period"} to export.`
          : exportMode === "category"
            ? "Pick at least one category to export."
            : exportMode === "client"
              ? "Pick at least one client to export."
              : "Pick a team member to export."
      );
      return;
    }

    if (exportSelection.events.length === 0) {
      showToast("No events match this selection.");
      return;
    }

    const { events, label } = exportSelection;

    if (exportContent === "team") {
      if (exportTeamCount === 0) {
        showToast("No team members in this selection.");
        return;
      }

      if (kind === "excel") {
        void exportTeamListExcel(events, label, exportTeamAmounts);
      } else if (kind === "pdf") {
        void exportTeamListPdf(events, label, exportTeamAmounts);
      } else {
        void exportTeamListCsv(events, label, exportTeamAmounts);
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
    exportMode,
    setExportMode,
    exportContent,
    setExportContent,
    exportTeamAmounts,
    setExportTeamAmounts,
    exportPeriodChoice,
    setExportPeriodChoice,
    exportDay,
    setExportDay,
    exportMonth,
    setExportMonth,
    exportYear,
    setExportYear,
    exportFrom,
    setExportFrom,
    exportTo,
    setExportTo,
    exportCategories,
    setExportCategories,
    exportMemberId,
    setExportMemberId,
    exportClients,
    setExportClients,
    exportPeriodMode,
    exportMemberOptions,
    exportPeriodValues,
    exportPeriodRange,
    exportSelection,
    exportTeamCount,
    exportPeriodInvalid,
    exportNeedsChoice,
    runExport
  };
}
