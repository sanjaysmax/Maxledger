import { lazy } from "react";
import type { Tab } from "../appConfig";
import type { AnalyticsView } from "./analytics/AnalyticsTab";
import { exportPendingPaymentsCSV } from "../services/exports/export";
import { exportBackup } from "../services/saving/backup";
import {
  exportPendingPaymentsExcel,
  exportBudgetsExcel,
  exportFullDataExcel
} from "../services/exports/excel";
import { exportPendingPaymentsPdf } from "../services/exports/pendingReport";
import { ensureEventClients } from "../services/cash/eventClients";
import type { useDataHandlers } from "../hooks/data/useDataHandlers";
import type { AppData } from "../types";

// Each screen other than Home is loaded the first time it is opened, which
// keeps the first download small. ScreenFrame shows a placeholder meanwhile.
const PendingPayments = lazy(() => import("./pending/PendingPayments"));
const CategoryManager = lazy(() => import("./categories/CategoryManager"));
const BudgetManager = lazy(() => import("./categories/BudgetManager"));
const RecurringEntries = lazy(() => import("./planner/RecurringEntries"));
const AnalyticsTab = lazy(() => import("./analytics/AnalyticsTab"));
const DistributionTab = lazy(() => import("./cash/DistributionTab"));
const SettingsScreen = lazy(() => import("./settings/SettingsScreen"));
const HelpCenter = lazy(() => import("./settings/HelpCenter"));

type Props = {
  activeTab: Tab;
  data: AppData;
  analyticsView: AnalyticsView;
  onAnalyticsViewChange: (view: AnalyticsView) => void;
  helpStart: { id?: string; n: number };
  // Every change to the ledger goes through these.
  handlers: ReturnType<typeof useDataHandlers>;
  deletePendingPayment: (id: string) => void;
  openTransactionFromPlanner: (transactionId: string) => void;
  onOpenSettings: () => void;
  onOpenHelp: () => void;
  onRestoreFile: () => void;
};

// Every screen except Home: pending, categories, budgets, analytics,
// distribution, settings and help. The app renders the one that is active.
export default function AppScreens({
  activeTab,
  data,
  analyticsView,
  onAnalyticsViewChange,
  helpStart,
  handlers,
  deletePendingPayment,
  openTransactionFromPlanner,
  onOpenSettings,
  onOpenHelp,
  onRestoreFile
}: Props) {
  return (
    <>
      {activeTab === "pending" && (
        <section className="pending-page">
          <PendingPayments
            payments={data.pendingPayments}
            categories={data.categories}
            eventClients={ensureEventClients(data)}
            onCreateClient={handlers.handleCreateClient}
            onChange={handlers.handlePendingChange}
            onReceive={handlers.handleReceive}
            onEdit={handlers.handlePendingEdit}
            onDelete={deletePendingPayment}
            onExportExcel={items => void exportPendingPaymentsExcel(items)}
            onExportPdf={(items, label) =>
              void exportPendingPaymentsPdf({ payments: items, label })
            }
            onExportCsv={items => void exportPendingPaymentsCSV(items)}
          />
        </section>
      )}

      {activeTab === "categories" && (
        <section className="pending-page">
          <section className="welcome">
            <p>Settings</p>
            <h2>Categories</h2>
          </section>

          <CategoryManager
            categories={data.categories}
            transactions={data.transactions}
            budgets={data.budgets}
            recurringEntries={data.recurringEntries ?? []}
            pendingPayments={data.pendingPayments}
            onChange={handlers.handleCategoriesChange}
          />
        </section>
      )}

      {activeTab === "budgets" && (
        <section className="pending-page">
          <section className="welcome">
            <p>Financial planning</p>
            <h2>Budgets</h2>
          </section>

          <BudgetManager
            budgets={data.budgets}
            categories={data.categories}
            transactions={data.transactions}
            onChange={handlers.handleBudgetsChange}
            onExportExcel={() =>
              void exportBudgetsExcel(data.budgets, data.transactions, data.categories)
            }
          />

          <RecurringEntries
            entries={data.recurringEntries ?? []}
            categories={data.categories}
            accounts={data.accounts}
            onChange={handlers.handleRecurringChange}
            onConfirm={handlers.handleRecurringConfirm}
            onSkip={handlers.handleRecurringSkip}
          />
        </section>
      )}

      {activeTab === "analytics" && (
        <AnalyticsTab
          data={data}
          view={analyticsView}
          onViewChange={onAnalyticsViewChange}
          onReceive={handlers.handleReceive}
          onOpenTransaction={openTransactionFromPlanner}
          onOpenSettings={onOpenSettings}
        />
      )}

      {activeTab === "distribution" && (
        <DistributionTab data={data} handlers={handlers} />
      )}

      {activeTab === "settings" && (
        <section className="pending-page">
          <section className="welcome">
            <h2>Settings</h2>
          </section>

          <SettingsScreen
            data={data}
            onOpenHelp={onOpenHelp}
            onExportExcel={() => void exportFullDataExcel(data)}
            onBackupFile={() => exportBackup(data)}
            onRestoreFile={onRestoreFile}
            onRestore={handlers.restoreLedger}
          />
        </section>
      )}

      {activeTab === "help" && (
        <HelpCenter key={helpStart.n} startTutorialId={helpStart.id} />
      )}
    </>
  );
}
