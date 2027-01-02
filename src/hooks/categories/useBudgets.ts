import { useMemo, useState } from "react";
import type { Budget, Category, Transaction } from "../../types";
import {
  budgetSpent,
  budgetStatus,
  sortBudgets,
  type BudgetStatus
} from "../../services/categories/budgetView";
import { childrenOf } from "../../services/categories/categoryTree";
import { confirmAction } from "../../services/ui/confirm";
import { monthKey } from "../../services/dates/dateRanges";
import { addMoney, sumMoney } from "../../services/money/money";
import { withoutWalletMoney } from "../../services/money/totals";
import { parseMoney } from "../../services/money/validation";
import { useStableCallback } from "../shared/useStableCallback";
import { useLatest } from "../shared/useLatest";

const BUDGET_TOOLS_MIN = 6;

export type BudgetStatusFilter = "all" | "ok" | "near" | "over";

/** Which budget form is open: a new budget, or one being changed. */
export type BudgetSheet = { kind: "add" } | { kind: "edit"; budget: Budget };

/** One card's figures. */
export interface BudgetRow {
  item: Budget;
  amount: number;
  spent: number;
  status: BudgetStatus;
  parts: { name: string; value: number }[];
}

interface Input {
  budgets: Budget[];
  categories: Category[];
  transactions: Transaction[];
  onChange: (budgets: Budget[]) => void;
}

function getCurrentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

/** State, figures and actions of the Budgets screen. */
export function useBudgets({ budgets, categories, transactions, onChange }: Input) {
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonth());
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<BudgetStatusFilter>("all");
  const [sheet, setSheet] = useState<BudgetSheet | null>(null);

  const latest = useLatest({ budgets, onChange });

  const monthBudgets = useMemo(
    () => budgets.filter(item => (item.month || getCurrentMonth()) === selectedMonth),
    [budgets, selectedMonth]
  );

  // Search and status chips only help once the list is long enough to need them.
  const showTools = monthBudgets.length >= BUDGET_TOOLS_MIN;

  const spending = useMemo(() => {
    const result: Record<string, number> = {};

    withoutWalletMoney(transactions)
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
      latest.current.onChange(latest.current.budgets.filter(item => item.id !== id));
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

  const clearFilters = () => {
    setSearch("");
    setStatusFilter("all");
  };

  return {
    month: { selectedMonth, setSelectedMonth, shiftMonth, monthLabel, atLastMonth },
    filters: {
      search,
      setSearch,
      statusFilter,
      setStatusFilter,
      clearFilters,
      showTools,
      statusCounts
    },
    form: { sheet, setSheet, saveBudget, editBudget, askRemove },
    totals: { totalSpent, budgeted, usedPercent },
    monthBudgets,
    visibleRows
  };
}
