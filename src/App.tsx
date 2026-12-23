import AppHeader from "./components/AppHeader";
import AppScreens from "./components/AppScreens";
import BottomNav from "./components/BottomNav";
import { useCallback, useMemo, useRef, useState } from "react";

import { Plus } from "lucide-react";

import TransactionSheet from "./components/TransactionSheet";
import TransactionFilters from "./components/TransactionFilters";
import TransactionList from "./components/TransactionList";
import Skeleton from "./components/Skeleton";

import DataUnreadable from "./components/DataUnreadable";
import type { DashboardPreferences, Transaction } from "./types";

import { dueForConfirmation } from "./services/recurringGenerate";
import CustomDashboard from "./components/CustomDashboard";
import BackupReminder from "./components/BackupReminder";

import { exportBackup } from "./services/backup";
import { useTransactionFilters } from "./hooks/useTransactionFilters";
import { useAppNavigation } from "./hooks/useAppNavigation";
import { useBalanceVisibility } from "./hooks/useBalanceVisibility";
import { useHomeListMotion } from "./hooks/useHomeListMotion";
import { useLedger } from "./hooks/useLedger";
import { useRecurringAutoAdd } from "./hooks/useRecurringAutoAdd";
import { useTransactionSheet } from "./hooks/useTransactionSheet";
import { useDataHandlers } from "./hooks/useDataHandlers";
import { useUndoDelete } from "./hooks/useUndoDelete";
import { useCloudSync } from "./hooks/useCloudSync";
import { useReminderSync } from "./hooks/useReminderSync";
import { NAV_TABS } from "./appConfig";
import { today } from "./services/format";
import { calculateTotals } from "./services/totals";
import { useFlip } from "./hooks/useFlip";
import SuccessCheck from "./components/SuccessCheck";
import ErrorBoundary from "./components/ErrorBoundary";
import ScreenFrame from "./components/ScreenFrame";

export default function App() {
  const {
    data,
    setData,
    loaded,
    storageError,
    setStorageError,
    dataUnreadable,
    dataRef,
    holdCloudRef,
    undoEntryRef
  } = useLedger();

  const { balanceVisible, toggleBalance, money } = useBalanceVisibility();

  const {
    activeTab,
    setActiveTab,
    analyticsView,
    setAnalyticsView,
    helpStart,
    openHelp
  } = useAppNavigation();

  const backupInputRef = useRef<HTMLInputElement>(null);
  const [showFilters, setShowFilters] = useState(false);

  const { syncState, retrySync } = useCloudSync({
    data,
    setData,
    dataRef,
    loaded,
    setStorageError,
    holdCloudRef,
    undoEntryRef
  });

  // Tapping a reminder opens the Pending tab.
  const openPending = useCallback(() => setActiveTab("pending"), [setActiveTab]);
  useReminderSync(data, dataRef, loaded, openPending);

  const {
    income,
    expenses,
    savings: balance
  } = useMemo(() => calculateTotals(data.transactions), [data.transactions]);

  // Home list: the list's slide animation is armed through snapshotList.
  const listRef = useRef<HTMLElement>(null);
  const snapshotList = useFlip(listRef);

  const {
    search,
    setSearch,
    filter,
    setFilter,
    categoryFilter,
    setCategoryFilter,
    dateFrom,
    setDateFrom,
    dateTo,
    setDateTo,
    amountMin,
    setAmountMin,
    amountMax,
    setAmountMax,
    sortOrder,
    setSortOrder,
    visibleTransactions,
    groupedTransactions,
    activePreset,
    activeFilterCount,
    hasActiveFilters,
    visibleIncome,
    visibleExpenses,
    clearTransactionFilters,
    applyDatePreset
  } = useTransactionFilters(data.transactions, snapshotList);

  const { newTransactionIds, listEntering } = useHomeListMotion({
    loaded,
    transactions: data.transactions
  });

  const {
    showForm,
    editingId,
    formType,
    selectedCategory,
    setSelectedCategory,
    selectedSub,
    setSelectedSub,
    fieldErrors,
    sheetClosing,
    formRef,
    saveCheck,
    setSaveCheck,
    editingTransaction,
    linkedLock,
    formSubOptions,
    availableCategories,
    openAddFormOfType,
    openAddForm,
    openEditForm,
    handleScrimClick,
    closeForm,
    changeFormType,
    saveTransaction,
    handleFormBlur,
    handleFormChange,
    handleSheetKeyDown
  } = useTransactionSheet({ data, setData, snapshotList });

  function openTransactionFromPlanner(transactionId: string) {
    const item = data.transactions.find(row => row.id === transactionId);

    if (!item) return;

    setActiveTab("home");
    openEditForm(item);
  }

  /** The delete is final: stop holding back the cloud save and sync it. */
  const { applyUndoable, deleteTransaction, deletePendingPayment } = useUndoDelete({
    setData,
    dataRef,
    snapshotList,
    holdCloudRef,
    undoEntryRef,
    retrySync
  });

  // After a restore: back to Home with no search or filter.
  const resetHomeView = () => {
    setActiveTab("home");
    setSearch("");
    setFilter("all");
  };

  const {
    handleDistributionsChange,
    handleRestore,
    handlePendingChange,
    handleCategoriesChange,
    handleBudgetsChange,
    handleRecurringChange,
    handleRecurringConfirm,
    handleRecurringSkip,
    handleDashboardPreferences,
    handleReceive
  } = useDataHandlers({
    setData,
    dataRef,
    applyUndoable,
    onRestored: resetHomeView
  });

  useRecurringAutoAdd({
    loaded,
    recurringEntries: data.recurringEntries,
    dataRef,
    setData
  });

  // Recurring entries waiting for the person to add or skip them.
  const recurringDueCount = dueForConfirmation(data.recurringEntries, today()).length;

  // Stable versions of the Home handlers. They always call the latest function,
  // but keep the same identity, so memoised parts of Home can skip redraws.
  const latestHandlers = useRef({
    openAddFormOfType,
    openAddForm,
    openEditForm,
    deleteTransaction,
    clearTransactionFilters,
    handleDashboardPreferences
  });
  latestHandlers.current = {
    openAddFormOfType,
    openAddForm,
    openEditForm,
    deleteTransaction,
    clearTransactionFilters,
    handleDashboardPreferences
  };

  const onAddIncome = useCallback(
    () => latestHandlers.current.openAddFormOfType("income"),
    []
  );
  const onAddExpense = useCallback(
    () => latestHandlers.current.openAddFormOfType("expense"),
    []
  );
  const onAddAny = useCallback(() => latestHandlers.current.openAddForm(), []);
  const onEditTransaction = useCallback(
    (item: Transaction) => latestHandlers.current.openEditForm(item),
    []
  );
  const onDeleteTransaction = useCallback(
    (id: string) => latestHandlers.current.deleteTransaction(id),
    []
  );
  const onClearTransactionFilters = useCallback(
    () => latestHandlers.current.clearTransactionFilters(),
    []
  );
  const onDashboardPreferences = useCallback(
    (next: DashboardPreferences) =>
      latestHandlers.current.handleDashboardPreferences(next),
    []
  );

  // The balance card carries the Income / Expense buttons (default: shown).
  const balanceCardShown = data.dashboardPreferences?.visible?.balance !== false;

  if (dataUnreadable) return <DataUnreadable />;

  if (!loaded) {
    return (
      <main className="app-shell" aria-busy="true">
        {activeTab === "home" && <div className="mx-hero-skel" aria-hidden="true" />}
        <Skeleton rows={activeTab === "home" ? 4 : 6} label="Loading your ledger" />
      </main>
    );
  }

  return (
    <main className="app-shell">
      <AppHeader
        activeTab={activeTab}
        syncState={syncState}
        onRetrySync={retrySync}
        onOpenHelp={() => openHelp()}
        balanceVisible={balanceVisible}
        onToggleBalance={toggleBalance}
      />

      {storageError && (
        <p role="alert" className="app-error-banner">
          {storageError}
        </p>
      )}

      <input
        ref={backupInputRef}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={handleRestore}
      />

      <ErrorBoundary scope="screen" resetKey={activeTab}>
        <ScreenFrame key={activeTab}>
          {activeTab === "home" && (
            <>
              <BackupReminder data={data} onBackup={() => exportBackup(data)} />

              <CustomDashboard
                balance={balance}
                income={income}
                expenses={expenses}
                transactions={data.transactions}
                pendingPayments={data.pendingPayments}
                categories={data.categories}
                money={money}
                preferences={data.dashboardPreferences}
                onPreferencesChange={onDashboardPreferences}
                onAddIncome={onAddIncome}
                onAddExpense={onAddExpense}
              />

              <section className="home-section-head">
                <div>
                  <h2>Transactions</h2>
                  <p>
                    {data.transactions.length}{" "}
                    {data.transactions.length === 1 ? "entry" : "entries"}
                  </p>
                </div>

                {/* The balance card already has Income / Expense buttons. This one
                    only appears when that card is hidden, so there is one add path. */}
                {!balanceCardShown && (
                  <button type="button" className="home-add-button" onClick={openAddForm}>
                    <Plus size={18} strokeWidth={1.5} /> Add
                  </button>
                )}
              </section>

              {showForm && (
                <TransactionSheet
                  closing={sheetClosing}
                  onKeyDown={handleSheetKeyDown}
                  onScrimClick={handleScrimClick}
                  formRef={formRef}
                  formType={formType}
                  isEditing={Boolean(editingId)}
                  editingTransaction={editingTransaction}
                  linkedLock={linkedLock}
                  fieldErrors={fieldErrors}
                  categories={data.categories}
                  availableCategories={availableCategories}
                  subOptions={formSubOptions}
                  selectedCategory={selectedCategory}
                  selectedSub={selectedSub}
                  onCategoryChange={name => {
                    setSelectedCategory(name);
                    setSelectedSub("");
                  }}
                  onSubChange={setSelectedSub}
                  onTypeChange={changeFormType}
                  onSubmit={saveTransaction}
                  onBlur={handleFormBlur}
                  onChange={handleFormChange}
                  onClose={closeForm}
                />
              )}

              <TransactionFilters
                search={search}
                onSearchChange={setSearch}
                showFilters={showFilters}
                onToggleFilters={() => setShowFilters(value => !value)}
                activeFilterCount={activeFilterCount}
                hasActiveFilters={hasActiveFilters}
                activePreset={activePreset}
                onPresetChange={applyDatePreset}
                transactions={data.transactions}
                categories={data.categories}
                categoryFilter={categoryFilter}
                onCategoryChange={value => {
                  snapshotList();
                  setCategoryFilter(value);
                }}
                sortOrder={sortOrder}
                onSortChange={value => {
                  snapshotList();
                  setSortOrder(value);
                }}
                dateFrom={dateFrom}
                onDateFromChange={value => {
                  snapshotList();
                  setDateFrom(value);
                }}
                dateTo={dateTo}
                onDateToChange={value => {
                  snapshotList();
                  setDateTo(value);
                }}
                amountMin={amountMin}
                onAmountMinChange={setAmountMin}
                amountMax={amountMax}
                onAmountMaxChange={setAmountMax}
                typeFilter={filter}
                onTypeFilterChange={value => {
                  snapshotList();
                  setFilter(value);
                }}
                onClearFilters={clearTransactionFilters}
              />

              {hasActiveFilters && (
                <p className="filter-summary home-summary" aria-live="polite">
                  <span>
                    <strong>{visibleTransactions.length}</strong>{" "}
                    {visibleTransactions.length === 1 ? "transaction" : "transactions"}
                  </span>
                  <span className="in">+{money(visibleIncome)}</span>
                  <span className="out">−{money(visibleExpenses)}</span>
                </p>
              )}

              <section
                ref={listRef}
                className={`transactions home-transactions${listEntering ? " mx-enter" : ""}`}
              >
                <TransactionList
                  groups={groupedTransactions}
                  hasAnyTransactions={data.transactions.length > 0}
                  hasActiveFilters={hasActiveFilters}
                  resetKey={[
                    search,
                    filter,
                    categoryFilter,
                    dateFrom,
                    dateTo,
                    amountMin,
                    amountMax,
                    sortOrder
                  ].join("|")}
                  categories={data.categories}
                  newTransactionIds={newTransactionIds}
                  onAdd={onAddAny}
                  onClearFilters={onClearTransactionFilters}
                  onEdit={onEditTransaction}
                  onDelete={onDeleteTransaction}
                  money={money}
                />
              </section>
            </>
          )}

          <AppScreens
            activeTab={activeTab}
            data={data}
            setData={setData}
            analyticsView={analyticsView}
            onAnalyticsViewChange={setAnalyticsView}
            helpStart={helpStart}
            handlePendingChange={handlePendingChange}
            handleReceive={handleReceive}
            handleCategoriesChange={handleCategoriesChange}
            handleBudgetsChange={handleBudgetsChange}
            handleRecurringChange={handleRecurringChange}
            handleRecurringConfirm={handleRecurringConfirm}
            handleRecurringSkip={handleRecurringSkip}
            handleDistributionsChange={handleDistributionsChange}
            deletePendingPayment={deletePendingPayment}
            openTransactionFromPlanner={openTransactionFromPlanner}
            onOpenSettings={() => setActiveTab("settings")}
            onOpenHelp={() => openHelp()}
            onRestoreFile={() => backupInputRef.current?.click()}
            onRestored={resetHomeView}
          />
        </ScreenFrame>
      </ErrorBoundary>

      <footer className="app-branding">
        <span>Made by</span>
        <strong>Sanjay S</strong>
      </footer>

      {/* Always in the page, so a screen reader announces the text when it appears. */}
      <div className="mx-sr-only" role="status" aria-live="polite">
        {saveCheck !== null ? "Saved" : ""}
      </div>

      {saveCheck !== null && (
        <SuccessCheck key={saveCheck} onDone={() => setSaveCheck(null)} />
      )}

      <BottomNav
        tabs={NAV_TABS}
        active={activeTab}
        onSelect={setActiveTab}
        budgetBadge={recurringDueCount}
      />
    </main>
  );
}
