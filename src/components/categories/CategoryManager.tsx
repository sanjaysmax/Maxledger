import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Plus, X, TrendingUp, TrendingDown, FolderOpen, Search } from "lucide-react";
import type {
  Budget,
  Category,
  PendingPayment,
  RecurringEntry,
  Transaction
} from "../../types";
import { confirmAction } from "../../services/ui/confirm";
import { showToast } from "../../services/ui/toast";
import CategoryRow from "./CategoryRow";
import CategorySheet from "./CategorySheet";
import EmptyState from "../shared/EmptyState";
import { buildCategoryList } from "../../services/categories/categoryList";
import { deleteBlocker } from "../../services/categories/categoryDelete";
import { childrenOf } from "../../services/categories/categoryTree";
import { useCategoriesEntrance } from "../../hooks/categories/useCategoriesEntrance";
import { useLatest } from "../../hooks/shared/useLatest";

// Search only helps once the list is long enough to need it.
const CATEGORY_SEARCH_MIN = 8;

interface Props {
  categories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
  recurringEntries: RecurringEntry[];
  pendingPayments: PendingPayment[];
  onChange: (
    categories: Category[],
    transactions: Transaction[],
    budgets: Budget[],
    recurringEntries: RecurringEntry[],
    pendingPayments: PendingPayment[]
  ) => void;
}

export default function CategoryManager({
  categories,
  transactions,
  budgets,
  recurringEntries,
  pendingPayments,
  onChange
}: Props) {
  // First visit of the session only: the blocks rise in one after another
  // (existing mx-rise-in and mx-stagger). Never replays, off in Reduced motion.
  const entering = useCategoriesEntrance();
  const rise = entering ? " mx-rise-in" : "";
  const [search, setSearch] = useState("");
  const [view, setView] = useState<"income" | "expense">("expense");
  // The add / edit sheet. Null while it is closed.
  const [sheet, setSheet] = useState<
    { kind: "add" } | { kind: "edit"; category: Category } | null
  >(null);
  const latest = useLatest({
    categories,
    transactions,
    budgets,
    recurringEntries,
    pendingPayments,
    onChange
  });

  async function deleteCategory(category: Category) {
    const blocker = deleteBlocker(category, {
      transactions,
      budgets,
      recurringEntries,
      pendingPayments
    });

    if (blocker) {
      showToast(blocker);
      return;
    }

    const childCount = childrenOf(categories, category.id).length;

    const confirmed = await confirmAction(
      childCount > 0
        ? `Delete the category "${category.name}"? Its ${childCount} sub categor${childCount === 1 ? "y" : "ies"} will stay and become main categories.`
        : `Delete the category "${category.name}"?`,
      { title: "Delete category", confirmLabel: "Delete", danger: true }
    );

    if (!confirmed) return;

    // The data may have changed while the question was open.
    const current = latest.current;
    const fresh = current.categories.find(c => c.id === category.id);
    if (!fresh) return;

    const newBlocker = deleteBlocker(fresh, current);

    if (newBlocker) {
      showToast(newBlocker);
      return;
    }

    // Its sub categories become main categories again; none is deleted.
    const now = Date.now();

    current.onChange(
      current.categories
        .filter(c => c.id !== category.id)
        .map(c =>
          c.parentId === category.id ? { ...c, parentId: undefined, updatedAt: now } : c
        ),
      current.transactions,
      current.budgets,
      current.recurringEntries,
      current.pendingPayments
    );
  }

  const showSearch = categories.length >= CATEGORY_SEARCH_MIN;
  const query = showSearch ? search.trim().toLowerCase() : "";

  // Usage counts, search matches and grouping in one pass, only when they change.
  const { rows, incomeMatches, expenseMatches } = useMemo(
    () => buildCategoryList(categories, transactions, view, query),
    [categories, transactions, view, query]
  );

  // Stable handlers, so a memoised row is not redrawn when the screen is.
  const deleteRef = useRef(deleteCategory);

  useEffect(() => {
    deleteRef.current = deleteCategory;
  });

  const onDelete = useCallback((category: Category) => {
    void deleteRef.current(category);
  }, []);
  const onEdit = useCallback(
    (category: Category) => setSheet({ kind: "edit", category }),
    []
  );

  return (
    <section
      className={`category-manager category-redesign cm cm7${entering ? " mx-stagger" : ""}`}
    >
      <div className={`cm-tabs${rise}`} role="group" aria-label="Category type">
        <button
          type="button"
          className={view === "expense" ? "active" : ""}
          aria-pressed={view === "expense"}
          onClick={() => setView("expense")}
        >
          <TrendingDown size={18} strokeWidth={1.5} aria-hidden="true" /> Expense{" "}
          <span>{expenseMatches}</span>
        </button>
        <button
          type="button"
          className={view === "income" ? "active" : ""}
          aria-pressed={view === "income"}
          onClick={() => setView("income")}
        >
          <TrendingUp size={18} strokeWidth={1.5} aria-hidden="true" /> Income{" "}
          <span>{incomeMatches}</span>
        </button>
      </div>

      {showSearch && (
        <div className={`transaction-search${rise}`}>
          <Search size={18} strokeWidth={1.5} aria-hidden="true" />
          <input
            aria-label="Search categories"
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder="Search categories"
          />
          {search && (
            <button type="button" aria-label="Clear search" onClick={() => setSearch("")}>
              <X size={18} strokeWidth={1.5} aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      <button
        type="button"
        className={`cm-add mx-btn mx-btn--primary mx-btn--block${rise}`}
        onClick={() => setSheet({ kind: "add" })}
      >
        <Plus size={18} strokeWidth={1.5} aria-hidden="true" /> Add {view} category
      </button>

      {rows.length ? (
        <ul
          className={`cm-list mx-card${rise}`}
          role="list"
          aria-label={`${view === "income" ? "Income" : "Expense"} categories`}
        >
          {rows.map(row => (
            <CategoryRow
              key={row.category.id}
              row={row}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          ))}
        </ul>
      ) : query ? (
        <EmptyState
          compact
          icon={<Search size={18} strokeWidth={1.5} aria-hidden="true" />}
          title={`No ${view} categories match`}
          hint="Try a different name."
          actionLabel="Clear search"
          onAction={() => setSearch("")}
        />
      ) : (
        <EmptyState
          compact
          icon={<FolderOpen size={18} strokeWidth={1.5} />}
          title={`No ${view} categories yet`}
          hint="Tap the button above to add one."
        />
      )}

      {sheet && (
        <CategorySheet
          key={sheet.kind === "edit" ? `edit-${sheet.category.id}` : "add"}
          editing={sheet.kind === "edit" ? sheet.category : null}
          initialType={view}
          categories={categories}
          transactions={transactions}
          budgets={budgets}
          recurringEntries={recurringEntries}
          pendingPayments={pendingPayments}
          onChange={onChange}
          onClosed={() => setSheet(null)}
        />
      )}
    </section>
  );
}
