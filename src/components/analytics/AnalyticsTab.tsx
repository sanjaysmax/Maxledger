import { lazy, Suspense, useState } from "react";
import Analytics, { defaultAnalyticsPeriod } from "./Analytics";
import SmartInsights from "./SmartInsights";
import Skeleton from "../shared/Skeleton";
import { exportTransactionsCSV } from "../../services/exports/export";
import type { AppData, PaymentReceipt } from "../../types";

// The Planner (forecast) is only needed when it is opened.
const Planner = lazy(() => import("../planner/Planner"));

export type AnalyticsView = "analytics" | "insights" | "planner";

interface Props {
  data: AppData;
  view: AnalyticsView;
  onViewChange: (view: AnalyticsView) => void;
  onReceive: (paymentId: string, receipt: PaymentReceipt, category?: string) => void;
  onOpenTransaction: (transactionId: string) => void;
  onOpenSettings: () => void;
}

/** The Analytics tab: charts, insights and the planner behind one switch. */
export default function AnalyticsTab({
  data,
  view,
  onViewChange,
  onReceive,
  onOpenTransaction,
  onOpenSettings
}: Props) {
  const analyticsView = view;
  const setAnalyticsView = onViewChange;

  // Kept here so the chosen period is still there after a look at Insights or Planner.
  const [period, setPeriod] = useState(defaultAnalyticsPeriod);

  return (
    <>
      <div
        className="filter-tabs pl-switch"
        role="group"
        aria-label="Analytics, insights or planner"
      >
        <button
          type="button"
          className={analyticsView === "analytics" ? "filter-active" : ""}
          aria-pressed={analyticsView === "analytics"}
          onClick={() => setAnalyticsView("analytics")}
        >
          Analytics
        </button>

        <button
          type="button"
          className={analyticsView === "insights" ? "filter-active" : ""}
          aria-pressed={analyticsView === "insights"}
          onClick={() => setAnalyticsView("insights")}
        >
          Insights
        </button>

        <button
          type="button"
          className={analyticsView === "planner" ? "filter-active" : ""}
          aria-pressed={analyticsView === "planner"}
          onClick={() => setAnalyticsView("planner")}
        >
          Planner
        </button>
      </div>

      {analyticsView === "analytics" ? (
        <Analytics
          categories={data.categories}
          transactions={data.transactions}
          pendingPayments={data.pendingPayments}
          distributions={data.cashDistributions || []}
          period={period}
          onPeriodChange={setPeriod}
          onExportCSV={(rows, clients) =>
            void exportTransactionsCSV(rows, data.categories, clients)
          }
        />
      ) : analyticsView === "insights" ? (
        <SmartInsights
          transactions={data.transactions}
          pendingPayments={data.pendingPayments}
          budgets={data.budgets}
          categories={data.categories}
          recurringEntries={data.recurringEntries}
        />
      ) : (
        <Suspense
          fallback={<Skeleton rows={4} variant="cards" label="Loading planner" />}
        >
          <Planner
            transactions={data.transactions}
            pendingPayments={data.pendingPayments}
            recurringEntries={data.recurringEntries}
            cashDistributions={data.cashDistributions}
            deletedTransactionIds={data.deletedTransactionIds}
            budgets={data.budgets}
            categories={data.categories}
            onReceive={onReceive}
            onOpenTransaction={onOpenTransaction}
            onOpenSettings={onOpenSettings}
          />
        </Suspense>
      )}
    </>
  );
}
