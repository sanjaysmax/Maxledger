import { memo, useMemo, useState } from "react";
import { useBudgetsEntrance } from "../hooks/useBudgetsEntrance";
import { useStableCallback } from "../hooks/useStableCallback";
import { currency } from "../services/analyticsFormat";
import {
  Plus,
  Trash2,
  Wallet,
  AlertCircle,
  AlertTriangle,
  CalendarDays,
  CheckCircle,
  ChevronLeft,
  ChevronRight,
  Download,
  Pencil,
  Search,
  X
} from "lucide-react";
import type { Budget, Category, Transaction } from "../types";
import { confirmAction } from "../services/confirm";
import FilterChips from "./FilterChips";
import EmptyState from "./EmptyState";
import PendingSheet from "./PendingSheet";
import { monthKey } from "../services/dateRanges";
import { categoryPath, childrenOf } from "../services/categoryTree";
import {
  budgetPercent,
  budgetSpent,
  budgetStatus,
  sortBudgets,
  type BudgetStatus
} from "../services/budgetView";
import MoneyText from "./MoneyText";
import { addMoney, subMoney, sumMoney } from "../services/money";
import { parseMoney } from "../services/validation";

export type { Budget } from "../types";

const BUDGET_TOOLS_MIN = 6;

type BudgetStatusFilter = "all" | "ok" | "near" | "over";

interface Props {
  budgets: Budget[];
  categories: Category[];
  transactions: Transaction[];
  onChange: (budgets: Budget[]) => void;
  onExportExcel?: () => void;
}

/** Which budget form is open: a new budget, or one being changed. */
type BudgetSheet = { kind: "add" } | { kind: "edit"; budget: Budget };

function getCurrentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

const statusText = {
  ok: "On track",
  near: "Near limit",
  over: "Over budget"
} as const;

// Status is a word and a mark (tick, circle, triangle), never colour alone.
const statusBadge = {
  ok: "mx-badge--ok",
  near: "mx-badge--warn",
  over: "mx-badge--bad"
} as const;

export default function BudgetManager({
  budgets,
  categories,
  transactions,
  onChange,
  onExportExcel
}: Props) {
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonth());
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<BudgetStatusFilter>("all");
  const [sheet, setSheet] = useState<BudgetSheet | null>(null);

  // First visit of the session only: the hero and cards rise in one after
  // another (existing mx-rise-in and mx-stagger). Never replays, off in Reduced motion.
  const entering = useBudgetsEntrance();
  const rise = entering ? " mx-rise-in" : "";

  const monthBudgets = useMemo(
    () => budgets.filter(item => (item.month || getCurrentMonth()) === selectedMonth),
    [budgets, selectedMonth]
  );

  // Search and status chips only help once the list is long enough to need them.
  const showTools = monthBudgets.length >= BUDGET_TOOLS_MIN;

  const spending = useMemo(() => {
    const result: Record<string, number> = {};

    transactions
      .filter(
        transaction =>
          transaction.type === "expense" && transaction.date.slice(0, 7) === selectedMonth
      )
      .forEach(transaction => {
        result[transaction.category] = addMoney(
          result[transaction.category] || 0,
          transaction.amount
        );
      });

    return result;
  }, [transactions, selectedMonth]);

  const totalSpent = useMemo(() => sumMoney(Object.values(spending)), [spending]);

  /** Saves the form. Returns the message to show in the sheet, or null when saved. */
  function saveBudget(form: FormData): string | null {
    // The category is locked while editing, and a locked field is not sent.
    const editing = sheet?.kind === "edit" ? sheet.budget : null;
    const category = editing
      ? editing.category
      : String(form.get("category") ?? "Overall");
    const value = parseMoney(String(form.get("amount") ?? ""));

    if (value === null) return "Enter a valid budget amount.";

    const existing = budgets.find(
      item =>
        item.category === category && (item.month || getCurrentMonth()) === selectedMonth
    );

    // A main category's budget already includes its sub categories, so a
    // budget on both would count the same spending twice.
    const chosen = categories.find(c => c.name === category && c.type === "expense");
    const overlapIds = chosen
      ? [
          chosen.parentId,
          ...childrenOf(categories, chosen.id).map(child => child.id)
        ].filter(Boolean)
      : [];
    const overlap = monthBudgets.find(item =>
      overlapIds.some(id => categories.find(c => c.id === id)?.name === item.category)
    );

    if (!existing && overlap) {
      return chosen?.parentId
        ? `"${overlap.category}" already has a budget that includes "${category}". Remove it first to budget "${category}" on its own.`
        : `"${overlap.category}" has its own budget, which "${category}" already includes. Remove it first to budget the whole of "${category}".`;
    }

    if (existing) {
      onChange(
        budgets.map(item =>
          item.id === existing.id
            ? { ...item, amount: value, month: selectedMonth, updatedAt: Date.now() }
            : item
        )
      );
    } else {
      onChange([
        ...budgets,
        {
          id: crypto.randomUUID(),
          category,
          amount: value,
          month: selectedMonth,
          createdAt: Date.now(),
          updatedAt: Date.now()
        }
      ]);
    }

    return null;
  }

  async function removeBudget(id: string) {
    const confirmed = await confirmAction("Remove this budget?", {
      title: "Remove budget",
      confirmLabel: "Remove",
      danger: true
    });

    if (confirmed) {
      onChange(budgets.filter(item => item.id !== id));
    }
  }

  // One pass per budget: spent (a main category counts its sub categories),
  // status and the sub category breakdown. Cards reuse it instead of redoing it.
  const rows = useMemo(
    () =>
      monthBudgets.map(item => {
        const spent = budgetSpent(categories, spending, totalSpent, item.category);
        const parentId =
          categories.find(c => c.name === item.category && c.type === "expense")?.id ??
          "";
        const parts = childrenOf(categories, parentId)
          .map(child => ({ name: child.name, value: spending[child.name] || 0 }))
          .filter(part => part.value > 0);

        return {
          item,
          amount: item.amount,
          spent,
          status: budgetStatus(item.amount, spent),
          parts
        };
      }),
    [monthBudgets, categories, spending, totalSpent]
  );

  const statusCounts = useMemo(() => {
    const counts = { all: rows.length, ok: 0, near: 0, over: 0 };
    rows.forEach(row => {
      counts[row.status] += 1;
    });
    return counts;
  }, [rows]);

  const query = showTools ? search.trim().toLowerCase() : "";

  const visibleRows = useMemo(
    () =>
      sortBudgets(
        rows.filter(
          row =>
            (!showTools || statusFilter === "all" || row.status === statusFilter) &&
            (!query || row.item.category.toLowerCase().includes(query))
        ),
        row => row.spent
      ),
    [rows, showTools, statusFilter, query]
  );

  const editBudget = useStableCallback((item: Budget) =>
    setSheet({ kind: "edit", budget: item })
  );
  const askRemove = useStableCallback((id: string) => void removeBudget(id));

  // Planning one month ahead is allowed, no further with the arrows.
  const atLastMonth = selectedMonth >= monthKey(1);

  const shiftMonth = (delta: number) => {
    const [year, month] = selectedMonth.split("-").map(Number);

    if (!year || !month) return;

    const next = new Date(year, month - 1 + delta, 1);
    setSelectedMonth(
      `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`
    );
  };

  const monthLabel = new Date(
    Number(selectedMonth.slice(0, 4)),
    Number(selectedMonth.slice(5, 7)) - 1
  ).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric"
  });

  // The overall budget if there is one, otherwise the category budgets added up.
  const overallBudget = monthBudgets.find(item => item.category === "Overall");
  const budgeted = overallBudget
    ? overallBudget.amount
    : sumMoney(monthBudgets.map(item => item.amount));
  const usedPercent = budgeted > 0 ? (totalSpent / budgeted) * 100 : 0;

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
              onAction={() => {
                setSearch("");
                setStatusFilter("all");
              }}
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

interface CardProps {
  item: Budget;
  spent: number;
  status: BudgetStatus;
  parts: { name: string; value: number }[];
  rise: boolean;
  onEdit: (item: Budget) => void;
  onRemove: (id: string) => void;
}

/** One budget. Memoised: it only redraws when its own figures change. */
const BudgetCard = memo(function BudgetCard({
  item,
  spent,
  status,
  parts,
  rise,
  onEdit,
  onRemove
}: CardProps) {
  const percentage = budgetPercent(item.amount, spent);
  const remaining = subMoney(item.amount, spent);

  return (
    <article className={`bm-card mx-card bm-${status}${rise ? " mx-rise-in" : ""}`}>
      <div className="bm-card-top">
        <div className="bm-card-title">
          <h3>{item.category}</h3>
          <span className={`bm-badge mx-badge ${statusBadge[status]} bm-badge-${status}`}>
            {status === "ok" ? (
              <CheckCircle size={14} strokeWidth={1.5} aria-hidden="true" />
            ) : status === "near" ? (
              <AlertCircle size={14} strokeWidth={1.5} aria-hidden="true" />
            ) : (
              <AlertTriangle size={14} strokeWidth={1.5} aria-hidden="true" />
            )}
            {statusText[status]}
          </span>
        </div>

        <div className="bm-card-actions">
          <button
            type="button"
            aria-label={`Edit ${item.category} budget`}
            onClick={() => onEdit(item)}
          >
            <Pencil size={18} strokeWidth={1.5} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="bm-danger"
            onClick={() => onRemove(item.id)}
            aria-label={`Remove ${item.category} budget`}
          >
            <Trash2 size={18} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="bm-card-main">
        <div className="bm-card-figures">
          <div className="bm-card-money">
            <strong>
              <MoneyText text={currency(spent)} className="mx-money--fit" />
            </strong>
            <span>
              of <MoneyText text={currency(item.amount)} />
            </span>
          </div>

          <p className="bm-left">
            {remaining < 0 ? (
              <>
                <MoneyText text={currency(Math.abs(remaining))} /> over budget
              </>
            ) : (
              <>
                <MoneyText text={currency(remaining)} /> remaining
              </>
            )}
          </p>
        </div>

        <span className="bm-pct">{Math.round(percentage)}%</span>
      </div>

      <div
        className={`bm-bar${status === "over" ? " bm-bar-over" : status === "near" ? " bm-bar-near" : ""}`}
        role="progressbar"
        aria-label={`${item.category} budget used`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(Math.min(100, percentage))}
        aria-valuetext={`${Math.round(percentage)} percent used, ${statusText[status]}`}
      >
        <span className="mx-grow-x" style={{ width: `${Math.min(percentage, 100)}%` }} />
      </div>

      {parts.length > 0 && (
        <p className="cm-hint">
          Includes {parts.map(part => `${part.name} ${currency(part.value)}`).join(" · ")}
        </p>
      )}
    </article>
  );
});

/** The sheet's fields. Read back with FormData, so each input keeps its name. */
function BudgetFields({
  categories,
  budget
}: {
  categories: Category[];
  budget?: Budget;
}) {
  const editing = budget !== undefined;
  const current = categories.find(
    c => c.name === budget?.category && c.type === "expense"
  );

  return (
    <>
      <div className="mx-field">
        <label htmlFor="budget-sheet-category">Budget category</label>
        {/* Changing the category would make a different budget, so it is locked. */}
        <select
          id="budget-sheet-category"
          name="category"
          defaultValue={budget?.category ?? "Overall"}
          disabled={editing}
        >
          {editing ? (
            <option value={budget.category}>
              {budget.category === "Overall"
                ? "Overall monthly budget"
                : current
                  ? categoryPath(categories, current)
                  : budget.category}
            </option>
          ) : (
            <>
              <option value="Overall">Overall monthly budget</option>
              {categories
                .filter(item => item.type === "expense")
                .map(item => (
                  <option key={item.id} value={item.name}>
                    {categoryPath(categories, item)}
                  </option>
                ))}
            </>
          )}
        </select>
      </div>

      <div className="mx-field">
        <label htmlFor="budget-sheet-amount">Budget amount (₹)</label>
        <input
          id="budget-sheet-amount"
          name="amount"
          type="number"
          min="1"
          step={budget && !Number.isInteger(budget.amount) ? "any" : "1"}
          inputMode="numeric"
          defaultValue={budget ? String(budget.amount) : undefined}
          placeholder="Enter amount"
          required
        />
      </div>

      <p className="form-hint">
        Saving again for the same category and month updates its amount.
      </p>
    </>
  );
}
