import { lazy } from "react";
import type { Dispatch, SetStateAction } from "react";
import type { Tab } from "../appConfig";
import type { Budget } from "./BudgetManager";
import type { AnalyticsView } from "./AnalyticsTab";
import { exportPendingPaymentsCSV } from "../services/export";
import { exportBackup } from "../services/backup";
import {
  exportPendingPaymentsExcel,
  exportBudgetsExcel,
  exportFullDataExcel
} from "../services/excel";
import { exportPendingPaymentsPdf } from "../services/pendingReport";
import { applyPendingEdit } from "../services/pendingEdit";
import { ensureEventClients } from "../services/eventClients";
import type { useDataHandlers } from "../hooks/useDataHandlers";
import type { AppData } from "../types";

// Each screen other than Home is loaded the first time it is opened, which
// keeps the first download small. ScreenFrame shows a placeholder meanwhile.
const PendingPayments = lazy(() => import("./PendingPayments"));
const CategoryManager = lazy(() => import("./CategoryManager"));
const BudgetManager = lazy(() => import("./BudgetManager"));
const RecurringEntries = lazy(() => import("./RecurringEntries"));
const AnalyticsTab = lazy(() => import("./AnalyticsTab"));
const DistributionTab = lazy(() => import("./DistributionTab"));
const SettingsScreen = lazy(() => import("./SettingsScreen"));
const HelpCenter = lazy(() => import("./HelpCenter"));

type Handlers = ReturnType<typeof useDataHandlers>;

type Props = {
  activeTab: Tab;
  data: AppData;
  setData: Dispatch<SetStateAction<AppData>>;
  analyticsView: AnalyticsView;
  onAnalyticsViewChange: (view: AnalyticsView) => void;
  helpStart: { id?: string; n: number };
  handlePendingChange: Handlers["handlePendingChange"];
  handleReceive: Handlers["handleReceive"];
  handleCategoriesChange: Handlers["handleCategoriesChange"];
  handleBudgetsChange: Handlers["handleBudgetsChange"];
  handleRecurringChange: Handlers["handleRecurringChange"];
  handleRecurringConfirm: Handlers["handleRecurringConfirm"];
  handleRecurringSkip: Handlers["handleRecurringSkip"];
  handleDistributionsChange: Handlers["handleDistributionsChange"];
  deletePendingPayment: (id: string) => void;
  openTransactionFromPlanner: (transactionId: string) => void;
  onOpenSettings: () => void;
  onOpenHelp: () => void;
  onRestoreFile: () => void;
  // Called after a restore from Settings, to go back to a clean Home.
  onRestored: () => void;
};

// Every screen except Home: pending, categories, budgets, analytics,
// distribution, settings and help. The app renders the one that is active.
export default function AppScreens({
  activeTab,
  data,
  setData,
  analyticsView,
  onAnalyticsViewChange,
  helpStart,
  handlePendingChange,
  handleReceive,
  handleCategoriesChange,
  handleBudgetsChange,
  handleRecurringChange,
  handleRecurringConfirm,
  handleRecurringSkip,
  handleDistributionsChange,
  deletePendingPayment,
  openTransactionFromPlanner,
  onOpenSettings,
  onOpenHelp,
  onRestoreFile,
  onRestored
}: Props) {
  return (
    <>
      {activeTab === "pending" && (
        <section className="pending-page">
          <section className="welcome">
            <p>Payments</p>
            <h2>Pending payments</h2>
          </section>

          <PendingPayments
            payments={data.pendingPayments}
            categories={data.categories}
            eventClients={ensureEventClients(data)}
            onCreateClient={name =>
              setData(current => {
                const now = Date.now();
                return {
                  ...current,
                  eventClients: [
                    ...ensureEventClients(current),
                    { id: crypto.randomUUID(), name, createdAt: now, updatedAt: now }
                  ]
                };
              })
            }
            onChange={handlePendingChange}
            onReceive={handleReceive}
            onEdit={(paymentId, changes) =>
              setData(current =>
                applyPendingEdit(current, paymentId, changes, Date.now())
              )
            }
            onDelete={deletePendingPayment}
            onExportExcel={() => void exportPendingPaymentsExcel(data.pendingPayments)}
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
            budgets={data.budgets as Budget[]}
            recurringEntries={data.recurringEntries ?? []}
            pendingPayments={data.pendingPayments}
            onChange={handleCategoriesChange}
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
            budgets={data.budgets as Budget[]}
            categories={data.categories}
            transactions={data.transactions}
            onChange={handleBudgetsChange}
            onExportExcel={() =>
              void exportBudgetsExcel(data.budgets as Budget[], data.transactions)
            }
          />

          <RecurringEntries
            entries={data.recurringEntries ?? []}
            categories={data.categories}
            accounts={data.accounts}
            onChange={handleRecurringChange}
            onConfirm={handleRecurringConfirm}
            onSkip={handleRecurringSkip}
          />
        </section>
      )}

      {activeTab === "analytics" && (
        <AnalyticsTab
          data={data}
          view={analyticsView}
          onViewChange={onAnalyticsViewChange}
          onReceive={handleReceive}
          onOpenTransaction={openTransactionFromPlanner}
          onOpenSettings={onOpenSettings}
        />
      )}

      {activeTab === "distribution" && (
        <DistributionTab
          data={data}
          setData={setData}
          onDistributionsChange={handleDistributionsChange}
          onPendingPaymentsChange={handlePendingChange}
        />
      )}

      {activeTab === "settings" && (
        <section className="pending-page">
          <section className="welcome">
            <p>Settings</p>
            <h2>Settings</h2>
          </section>

          <SettingsScreen
            data={data}
            onOpenHelp={onOpenHelp}
            onExportExcel={() => void exportFullDataExcel(data)}
            onBackupFile={() => exportBackup(data)}
            onRestoreFile={onRestoreFile}
            onRestore={restoredData => {
              setData({
                ...restoredData,
                budgets: restoredData.budgets || [],
                teamMembers: restoredData.teamMembers || [],
                eventCategories: restoredData.eventCategories,
                eventClients: restoredData.eventClients,
                cashDistributions: restoredData.cashDistributions || [],
                deletedTransactionIds: restoredData.deletedTransactionIds || []
              });

              onRestored();
            }}
          />
        </section>
      )}

      {activeTab === "help" && (
        <HelpCenter key={helpStart.n} startTutorialId={helpStart.id} />
      )}
    </>
  );
}
