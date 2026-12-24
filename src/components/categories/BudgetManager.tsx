import { useBudgetsEntrance } from "../../hooks/categories/useBudgetsEntrance";
import { useBudgets } from "../../hooks/categories/useBudgets";
import { currency } from "../../services/insights/analyticsFormat";
import {
  Plus,
  Wallet,
  AlertCircle,
  AlertTriangle,
  CalendarDays,
  CheckCircle,
  ChevronLeft,
  ChevronRight,
  Download,
  Search,
  X
} from "lucide-react";
import type { Budget, Category, Transaction } from "../../types";
import BudgetCard from "./BudgetCard";
import BudgetFields from "./BudgetFields";
import FilterChips from "../shared/FilterChips";
import EmptyState from "../shared/EmptyState";
import PendingSheet from "../shared/PendingSheet";
import MoneyText from "../shared/MoneyText";

interface Props {
  budgets: Budget[];
  categories: Category[];
  transactions: Transaction[];
  onChange: (budgets: Budget[]) => void;
  onExportExcel?: () => void;
}

export default function BudgetManager({
  budgets,
  categories,
  transactions,
  onChange,
  onExportExcel
}: Props) {
  const { month, filters, form, totals, monthBudgets, visibleRows } = useBudgets({
    budgets,
    categories,
    transactions,
    onChange
  });
  const { selectedMonth, setSelectedMonth, shiftMonth, monthLabel, atLastMonth } = month;
  const {
    search,
    setSearch,
    statusFilter,
    setStatusFilter,
    clearFilters,
    showTools,
    statusCounts
  } = filters;
  const { sheet, setSheet, saveBudget, editBudget, askRemove } = form;
  const { totalSpent, budgeted, usedPercent } = totals;

  // First visit of the session only: the hero and cards rise in one after
  // another (existing mx-rise-in and mx-stagger). Never replays, off in Reduced motion.
  const entering = useBudgetsEntrance();
  const rise = entering ? " mx-rise-in" : "";

  return (
    <section className={`budget-page bm bm7${entering ? " mx-stagger" : ""}`}>
      <div className={`bm-month-nav${rise}`}>
        <button type="button" aria-label="Previous month" onClick={() => shiftMonth(-1)}>
          <ChevronLeft size={18} strokeWidth={1.5} />
        </button>

        <div className="budget-month-picker">
          <CalendarDays size={18} strokeWidth={1.5} />
          <div>
            <label htmlFor="budget-month" className="mx-sr-only">
              Select month
            </label>
            <input
              id="budget-month"
              type="month"
              value={selectedMonth}
              onChange={event => setSelectedMonth(event.target.value)}
            />
          </div>
        </div>

        <button
          type="button"
          aria-label="Next month"
          disabled={atLastMonth}
          onClick={() => shiftMonth(1)}
        >
          <ChevronRight size={18} strokeWidth={1.5} />
        </button>
      </div>

      <div className={`bm-hero mx-card mx-card--hero${rise}`}>
        <div className="bm-hero-top">
          <div>
            <span className="bm-eyebrow">Total spending · {monthLabel}</span>
            <p className="bm-hero-amount">
              <MoneyText text={currency(totalSpent)} className="mx-money--display" />
            </p>
            <span className="double-rule mx-grow-x" aria-hidden="true" />
          </div>
          <Wallet size={28} strokeWidth={1.5} aria-hidden="true" />
        </div>

        {budgeted > 0 ? (
          <>
            <div
              className={`bm-bar${usedPercent > 100 ? " bm-bar-over" : usedPercent >= 80 ? " bm-bar-near" : ""}`}
              role="progressbar"
              aria-label="Share of total budget used"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(Math.min(100, usedPercent))}
              aria-valuetext={`${Math.round(usedPercent)} percent of the budget used`}
            >
              <span
                className="mx-grow-x"
                style={{ width: `${Math.min(usedPercent, 100)}%` }}
              />
            </div>
            <p className="bm-hero-note">
              {Math.round(usedPercent)}% of <MoneyText text={currency(budgeted)} />{" "}
              budgeted
            </p>
          </>
        ) : (
          <p className="bm-hero-note">No budgets set for this month yet.</p>
        )}

        {monthBudgets.length > 0 && !showTools && (
          <div className="bm-counts">
            <span className="bm-count bm-count-ok mx-badge mx-badge--ok">
              <CheckCircle size={14} strokeWidth={1.5} aria-hidden="true" />
              {statusCounts.ok} on track
            </span>
            <span className="bm-count bm-count-near mx-badge mx-badge--warn">
              <AlertCircle size={14} strokeWidth={1.5} aria-hidden="true" />
              {statusCounts.near} near
            </span>
            <span className="bm-count bm-count-over mx-badge mx-badge--bad">
              <AlertTriangle size={14} strokeWidth={1.5} aria-hidden="true" />
              {statusCounts.over} over
            </span>
          </div>
        )}
      </div>

      <button
        type="button"
        className={`bm-add mx-btn mx-btn--primary mx-btn--block${rise}`}
        aria-haspopup="dialog"
        onClick={() => setSheet({ kind: "add" })}
      >
        <Plus size={18} strokeWidth={1.5} />
        Set a budget
      </button>

      {showTools && (
        <>
          <div className="transaction-search">
            <Search size={18} strokeWidth={1.5} />
            <input
              aria-label="Search budgets by category"
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Search budgets by category"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearch("")}
              >
                <X size={18} strokeWidth={1.5} />
              </button>
            )}
          </div>

          <FilterChips
            label="Budget status"
            chips={[
              { id: "all", label: "All", count: statusCounts.all },
              { id: "ok", label: "On track", count: statusCounts.ok },
              { id: "near", label: "Near limit", count: statusCounts.near },
              { id: "over", label: "Over budget", count: statusCounts.over }
            ]}
            value={statusFilter}
            onChange={setStatusFilter}
          />
        </>
      )}

      <div className={`bm-list${entering ? " mx-stagger" : ""}`}>
        <div className={`bm-list-head${rise}`}>
          <h3>Budgets</h3>

          {onExportExcel && (
            <button
              type="button"
              className="bm-export mx-btn mx-btn--secondary mx-btn--sm"
              onClick={onExportExcel}
              disabled={budgets.length === 0}
            >
              <Download size={18} strokeWidth={1.5} /> Excel
            </button>
          )}
        </div>

        {visibleRows.length === 0 ? (
          monthBudgets.length === 0 ? (
            <EmptyState
              icon={<Wallet />}
              title="No budgets for this month"
              hint="Tap Set a budget to start tracking."
              actionLabel="Set a budget"
              onAction={() => setSheet({ kind: "add" })}
            />
          ) : (
            <EmptyState
              icon={<Search />}
              title="No budgets match these filters"
              hint="Try another status or clear the search."
              actionLabel="Clear filters"
              onAction={clearFilters}
            />
          )
        ) : (
          visibleRows.map((row, index) => (
            <BudgetCard
              key={row.item.id}
              item={row.item}
              spent={row.spent}
              status={row.status}
              parts={row.parts}
              rise={entering && index < 6}
              onEdit={editBudget}
              onRemove={askRemove}
            />
          ))
        )}
      </div>

      {sheet && (
        <PendingSheet
          key={sheet.kind === "edit" ? `edit-${sheet.budget.id}` : "add"}
          title={sheet.kind === "edit" ? "Edit budget" : "Set a budget"}
          subtitle={
            sheet.kind === "edit"
              ? `${sheet.budget.category} · ${monthLabel}`
              : monthLabel
          }
          submitLabel="Save budget"
          onSubmit={saveBudget}
          onClosed={() => setSheet(null)}
        >
          <BudgetFields
            categories={categories}
            budget={sheet.kind === "edit" ? sheet.budget : undefined}
          />
        </PendingSheet>
      )}
    </section>
  );
}
