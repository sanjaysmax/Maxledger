import { useMemo, useState } from "react";
import type {
  CashDistribution,
  Category,
  PendingPayment,
  Transaction
} from "../../types";
import {
  exportCategoryOptions,
  matchesExportSelection
} from "../../services/categories/categoryTree";
import { NO_CLIENT } from "../../services/cash/cashExportScope";
import { splitClients } from "../../services/cash/clientList";
import {
  buildClientLookup,
  buildClientLabels,
  clientsInEntries,
  matchesClientSelection
} from "../../services/home/transactionClients";
import { printPeriodFinancialReport } from "../../services/exports/report";
import { exportFinancialReportExcel } from "../../services/exports/excel";
import { computePeriodRange } from "../../services/dates/periodRange";
import type { AnalyticsPeriod } from "../../services/insights/analyticsPeriod";

interface Input {
  categories: Category[];
  /** The rows of the chosen period. */
  filteredTransactions: Transaction[];
  pendingPayments: PendingPayment[];
  distributions: CashDistribution[];
  period: AnalyticsPeriod;
  periodLabel: string;
  invalidRange: boolean;
}

/** What the export panel offers, what is chosen, and the PDF and Excel actions. */
export function useAnalyticsExport({
  categories,
  filteredTransactions,
  pendingPayments,
  distributions,
  period,
  periodLabel,
  invalidRange
}: Input) {
  const {
    mode,
    month: selectedMonth,
    year: selectedYear,
    from: startDate,
    to: endDate
  } = period;

  // Chosen export categories. An empty list means every category.
  const [exportSelected, setExportSelected] = useState<string[]>([]);
  // Chosen export clients. An empty list means every client.
  const [exportClientsSelected, setExportClientsSelected] = useState<string[]>([]);

  // Choices for the export filter, from the chosen period: each main category,
  // then its sub categories. A main takes in all its sub categories.
  const exportCategories = useMemo(
    () => exportCategoryOptions(categories, filteredTransactions),
    [categories, filteredTransactions]
  );

  // Chosen categories that exist in the current period. If none are left
  // (for example after changing the period), the export covers all categories.
  const activeCategories = useMemo(
    () =>
      exportSelected.filter(key => exportCategories.some(option => option.key === key)),
    [exportSelected, exportCategories]
  );
  const allCategories = activeCategories.length === 0;

  // Clients found on the entries of the chosen period, for the client filter.
  const clientsOf = useMemo(
    () => buildClientLookup(pendingPayments, distributions),
    [pendingPayments, distributions]
  );
  const exportClientNames = useMemo(
    () => clientsInEntries(filteredTransactions, clientsOf),
    [filteredTransactions, clientsOf]
  );
  const exportClientOptions = useMemo(
    () => (exportClientNames.length > 0 ? [...exportClientNames, NO_CLIENT] : []),
    [exportClientNames]
  );
  const activeClients = useMemo(
    () => exportClientsSelected.filter(name => exportClientOptions.includes(name)),
    [exportClientsSelected, exportClientOptions]
  );
  const allClients = activeClients.length === 0;

  // Clients saved on payments or events that have no entry in this period yet.
  // Pending payments only reach the report once money is received.
  const unusedClients = useMemo(() => {
    const used = new Set(exportClientNames.map(name => name.toLowerCase()));
    const saved = new Map<string, string>();
    for (const source of [...pendingPayments, ...distributions]) {
      for (const name of splitClients(source.clientName)) {
        if (!used.has(name.toLowerCase())) saved.set(name.toLowerCase(), name);
      }
    }
    return [...saved.values()].sort((a, b) => a.localeCompare(b));
  }, [pendingPayments, distributions, exportClientNames]);

  const exportRows = useMemo(
    () =>
      allCategories && allClients
        ? filteredTransactions
        : filteredTransactions.filter(
            item =>
              (allCategories ||
                matchesExportSelection(categories, item, activeCategories)) &&
              (allClients || matchesClientSelection(clientsOf(item), activeClients))
          ),
    [
      categories,
      filteredTransactions,
      activeCategories,
      allCategories,
      clientsOf,
      activeClients,
      allClients
    ]
  );

  // Client names shown beside each exported row.
  const exportClientLabels = useMemo(
    () => buildClientLabels(exportRows, clientsOf),
    [exportRows, clientsOf]
  );

  const exportLabel = [
    periodLabel,
    allCategories
      ? ""
      : activeCategories.length <= 2
        ? activeCategories.join(", ")
        : `${activeCategories.length} categories`,
    allClients
      ? ""
      : activeClients.length <= 2
        ? activeClients.map(name => (name === NO_CLIENT ? "No client" : name)).join(", ")
        : `${activeClients.length} clients`
  ]
    .filter(Boolean)
    .join(" - ");

  const toggleExportClient = (name: string) =>
    setExportClientsSelected(current =>
      current.includes(name) ? current.filter(item => item !== name) : [...current, name]
    );

  const toggleExportCategory = (name: string) =>
    setExportSelected(current =>
      current.includes(name) ? current.filter(item => item !== name) : [...current, name]
    );

  const canExport = !invalidRange && exportRows.length > 0;

  // The report's pending section covers the same dates as its transactions.
  const reportRange = useMemo(
    () =>
      computePeriodRange(mode, {
        day: "",
        month: selectedMonth,
        year: selectedYear,
        from: startDate,
        to: endDate
      }),
    [mode, selectedMonth, selectedYear, startDate, endDate]
  );

  const exportPDF = () => {
    printPeriodFinancialReport(
      exportRows,
      exportLabel,
      // Pending payments have no category, so only add them to the full report.
      allCategories && allClients ? pendingPayments : undefined,
      { from: reportRange.from, to: reportRange.to },
      categories,
      exportClientLabels
    );
  };

  const exportExcel = () => {
    void exportFinancialReportExcel(
      exportRows,
      exportLabel,
      categories,
      exportClientLabels
    );
  };

  return {
    exportCategories,
    activeCategories,
    allCategories,
    exportClientOptions,
    activeClients,
    allClients,
    unusedClients,
    exportRows,
    exportClientLabels,
    exportLabel,
    canExport,
    toggleExportClient,
    toggleExportCategory,
    clearExportCategories: () => setExportSelected([]),
    clearExportClients: () => setExportClientsSelected([]),
    exportPDF,
    exportExcel
  };
}
