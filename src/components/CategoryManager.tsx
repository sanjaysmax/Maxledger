import { useState } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  X,
  TrendingUp,
  TrendingDown,
  FolderOpen,
  Search
} from "lucide-react";
import type {
  Budget,
  Category,
  PendingPayment,
  RecurringEntry,
  Transaction
} from "../types";
import { confirmAction } from "../services/confirm";
import { showToast } from "../services/toast";
import { emojiFor } from "../services/emoji";
import CategorySheet from "./CategorySheet";
import EmptyState from "./EmptyState";
import { childrenOf } from "../services/categoryTree";
import { useCategoriesEntrance } from "../hooks/useCategoriesEntrance";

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

  async function deleteCategory(category: Category) {
    const transactionCount = transactions.filter(
      t => t.category === category.name && t.type === category.type
    ).length;

    const budgetCount =
      category.type === "expense"
        ? budgets.filter(b => b.category === category.name).length
        : 0;

    if (transactionCount > 0) {
      showToast(
        `"${category.name}" is used by ${transactionCount} transaction${transactionCount === 1 ? "" : "s"}. Change those transactions to another category first.`
      );
      return;
    }

    if (budgetCount > 0) {
      showToast(
        `"${category.name}" has ${budgetCount} budget${budgetCount === 1 ? "" : "s"}. Remove ${budgetCount === 1 ? "it" : "them"} in Budgets first.`
      );
      return;
    }

    // Recurring entries and income pending payments also store the category
    // name. Deleting it would leave them pointing at a category that is gone.
    const recurringCount = recurringEntries.filter(
      entry => entry.category === category.name && entry.type === category.type
    ).length;

    if (recurringCount > 0) {
      showToast(
        `"${category.name}" is used by ${recurringCount} recurring entr${recurringCount === 1 ? "y" : "ies"}. Change ${recurringCount === 1 ? "it" : "them"} in Recurring first.`
      );
      return;
    }

    const pendingCount =
      category.type === "income"
        ? pendingPayments.filter(p => p.category === category.name).length
        : 0;

    if (pendingCount > 0) {
      showToast(
        `"${category.name}" is used by ${pendingCount} pending payment${pendingCount === 1 ? "" : "s"}. Change ${pendingCount === 1 ? "its" : "their"} category in Pending first.`
      );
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

    // Its sub categories become main categories again; none is deleted.
    const now = Date.now();

    onChange(
      categories
        .filter(c => c.id !== category.id)
        .map(c =>
          c.parentId === category.id ? { ...c, parentId: undefined, updatedAt: now } : c
        ),
      transactions,
      budgets,
      recurringEntries,
      pendingPayments
    );
  }

  // How many transactions use each category, split by type like the delete check.
  const usage: Record<string, number> = {};
  transactions.forEach(t => {
    const key = `${t.type}:${t.category}`;
    usage[key] = (usage[key] || 0) + 1;
  });

  const showSearch = categories.length >= CATEGORY_SEARCH_MIN;
  const query = showSearch ? search.trim().toLowerCase() : "";
  const matches = (category: Category) => {
    if (!query) return true;

    const own = (item: Category) =>
      item.name.toLowerCase().includes(query) ||
      (item.subCategories ?? []).some(s => s.toLowerCase().includes(query));

    const parent = category.parentId
      ? categories.find(c => c.id === category.parentId)
      : undefined;

    return (
      own(category) ||
      Boolean(parent && own(parent)) ||
      childrenOf(categories, category.id).some(own)
    );
  };

  const incomeMatches = categories.filter(c => c.type === "income" && matches(c)).length;
  const expenseMatches = categories.filter(
    c => c.type === "expense" && matches(c)
  ).length;

  const visible = categories.filter(c => c.type === view && matches(c));
  const visibleIds = new Set(visible.map(c => c.id));
  // Each main category is followed by its sub categories.
  const items = visible
    .filter(c => !c.parentId || !visibleIds.has(c.parentId))
    .flatMap(root => [root, ...visible.filter(c => c.parentId === root.id)]);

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
          <TrendingDown size={18} strokeWidth={1.5} /> Expense{" "}
          <span>{expenseMatches}</span>
        </button>
        <button
          type="button"
          className={view === "income" ? "active" : ""}
          aria-pressed={view === "income"}
          onClick={() => setView("income")}
        >
          <TrendingUp size={18} strokeWidth={1.5} /> Income <span>{incomeMatches}</span>
        </button>
      </div>

      {showSearch && (
        <div className={`transaction-search${rise}`}>
          <Search size={18} strokeWidth={1.5} />
          <input
            aria-label="Search categories"
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder="Search categories"
          />
          {search && (
            <button type="button" aria-label="Clear search" onClick={() => setSearch("")}>
              <X size={18} strokeWidth={1.5} />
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

      {items.length ? (
        <div className={`cm-list mx-card${rise}`}>
          {items.map(category => {
            const kids = childrenOf(categories, category.id);
            const parent = category.parentId
              ? categories.find(c => c.id === category.parentId)
              : undefined;
            const own = usage[`${category.type}:${category.name}`] || 0;
            const used = kids.reduce(
              (sum, kid) => sum + (usage[`${kid.type}:${kid.name}`] || 0),
              own
            );
            const categoryEmoji = emojiFor(category.name, categories, category.type);

            return (
              <article
                className={`cm-row mx-row${parent ? " cm-row--sub" : ""}${kids.length ? " cm-row--parent" : ""}`}
                key={category.id}
              >
                <span className="cm-lead" aria-hidden="true">
                  {categoryEmoji ? (
                    <span className="emoji-badge">{categoryEmoji}</span>
                  ) : (
                    <span
                      className="cm-dot"
                      style={{ background: category.color || "#91A86B" }}
                    />
                  )}
                </span>
                <div className="cm-info">
                  <strong>{category.name}</strong>
                  {parent ? (
                    <span className="cm-sr">Sub category of {parent.name}. </span>
                  ) : null}
                  <span className={used === 0 ? "cm-unused" : undefined}>
                    {used === 0
                      ? "Not used yet"
                      : `${used} transaction${used === 1 ? "" : "s"}`}
                    {kids.length
                      ? ` · ${kids.length} sub categor${kids.length === 1 ? "y" : "ies"}`
                      : ""}
                  </span>
                  {kids.length && own > 0 ? (
                    <span className="cm-sub-line">
                      {own} older entr{own === 1 ? "y" : "ies"} kept on this heading
                    </span>
                  ) : null}
                  {category.subCategories?.length ? (
                    <span className="cm-sub-line">
                      {category.subCategories.join(" · ")}
                    </span>
                  ) : null}
                </div>
                <div className="cm-actions">
                  <button
                    type="button"
                    onClick={() => setSheet({ kind: "edit", category })}
                    aria-label={`Edit ${category.name}`}
                  >
                    <Pencil size={18} strokeWidth={1.5} />
                  </button>
                  <button
                    type="button"
                    className="cm-danger"
                    onClick={() => deleteCategory(category)}
                    aria-label={`Delete ${category.name}`}
                  >
                    <Trash2 size={18} strokeWidth={1.5} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : query ? (
        <EmptyState
          compact
          icon={<Search size={18} strokeWidth={1.5} />}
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
