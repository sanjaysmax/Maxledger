import { useState, type FormEvent } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  X,
  Check,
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
import { renameCategoryEverywhere } from "../services/categoryRename";
import { confirmAction } from "../services/confirm";
import { showToast } from "../services/toast";
import { emojiFor } from "../services/emoji";
import EmojiPicker from "./EmojiPicker";
import EmptyState from "./EmptyState";
import { isReducedMotion } from "../services/motionPref";
import { childrenOf, hasChildren, parentProblem } from "../services/categoryTree";

const MAX_SUBS = 30;

// Search only helps once the list is long enough to need it.
const CATEGORY_SEARCH_MIN = 8;

/** Every colour offered in the picker. The first eight are the original soft shades. */
const COLOR_OPTIONS: { name: string; hex: string }[] = [
  { name: "Sage", hex: "#91A86B" },
  { name: "Steel blue", hex: "#6D9CC8" },
  { name: "Lavender", hex: "#A18BC4" },
  { name: "Sand", hex: "#C69A62" },
  { name: "Dusty rose", hex: "#C77F78" },
  { name: "Seafoam", hex: "#6EAAA0" },
  { name: "Olive", hex: "#B4A56B" },
  { name: "Slate", hex: "#8995A5" },
  { name: "Red", hex: "#EF4444" },
  { name: "Rose", hex: "#F43F5E" },
  { name: "Pink", hex: "#EC4899" },
  { name: "Fuchsia", hex: "#D946EF" },
  { name: "Purple", hex: "#A855F7" },
  { name: "Violet", hex: "#8B5CF6" },
  { name: "Indigo", hex: "#6366F1" },
  { name: "Blue", hex: "#3B82F6" },
  { name: "Sky", hex: "#0EA5E9" },
  { name: "Cyan", hex: "#06B6D4" },
  { name: "Teal", hex: "#14B8A6" },
  { name: "Emerald", hex: "#10B981" },
  { name: "Green", hex: "#22C55E" },
  { name: "Lime", hex: "#84CC16" },
  { name: "Yellow", hex: "#EAB308" },
  { name: "Amber", hex: "#F59E0B" },
  { name: "Orange", hex: "#F97316" },
  { name: "Brown", hex: "#A16207" },
  { name: "Grey", hex: "#9CA3AF" },
  { name: "Light grey", hex: "#E5E7EB" }
];

const PALETTE = COLOR_OPTIONS.map(option => option.hex);

/** The colour input only accepts #rrggbb, so anything else falls back to the first colour. */
const asPickerValue = (value: string): string =>
  /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : PALETTE[0].toLowerCase();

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
  const [name, setName] = useState("");
  const [type, setType] = useState<"income" | "expense">("income");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [view, setView] = useState<"income" | "expense">("expense");
  const [showForm, setShowForm] = useState(false);
  const colors = PALETTE;
  const [color, setColor] = useState(colors[0]);
  const [emoji, setEmoji] = useState("");
  const [subs, setSubs] = useState<string[]>([]);
  const [subInput, setSubInput] = useState("");
  const [parentId, setParentId] = useState("");
  const [adoptIds, setAdoptIds] = useState<string[]>([]);

  // Colours other categories already use (lower case), with the category's name.
  // The category being edited does not count against itself.
  const colorOwners = new Map<string, string>();

  categories.forEach(item => {
    if (item.id !== editingId && item.color)
      colorOwners.set(item.color.toLowerCase(), item.name);
  });

  function resetForm() {
    setName("");
    setParentId("");
    setAdoptIds([]);
    setEmoji("");
    setSubs([]);
    setSubInput("");
    setEditingId(null);
    setType(view);
    setShowForm(false);
  }

  // Open an empty form for the tab that is showing, with the next palette colour.
  function openAddForm() {
    setEditingId(null);
    setParentId("");
    setAdoptIds([]);
    setName("");
    setEmoji("");
    setSubs([]);
    setSubInput("");
    setType(view);
    // First palette colour no other category uses (all are taken: start from the first).
    const taken = new Set(categories.map(item => (item.color || "").toLowerCase()));
    setColor(colors.find(item => !taken.has(item.toLowerCase())) ?? colors[0]);
    setShowForm(true);
  }

  // Adds the typed sub category. Returns the new list so Save can include a
  // name that was typed but not yet added.
  function addSub(): string[] {
    const clean = subInput.trim().replace(/\s+/g, " ");

    if (!clean) return subs;

    if (subs.some(s => s.toLowerCase() === clean.toLowerCase())) {
      showToast("This sub category already exists.");
      return subs;
    }

    if (subs.length >= MAX_SUBS) {
      showToast(`A category can have up to ${MAX_SUBS} sub categories.`);
      return subs;
    }

    const next = [...subs, clean];
    setSubs(next);
    setSubInput("");
    return next;
  }

  function removeSub(subName: string) {
    // Only the category being edited can have entries to protect.
    const old = categories.find(c => c.id === editingId);
    const inUse = old
      ? transactions.filter(
          t => t.category === old.name && t.type === old.type && t.subCategory === subName
        ).length
      : 0;

    if (inUse > 0) {
      showToast(
        `"${subName}" is used by ${inUse} transaction${inUse === 1 ? "" : "s"}. Change those transactions first.`
      );
      return;
    }

    setSubs(current => current.filter(s => s !== subName));
  }

  async function saveCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const cleanName = name.trim().replace(/\s+/g, " ");

    if (!cleanName) {
      showToast("Enter a category name.");
      return;
    }

    const duplicate = categories.some(
      c =>
        c.type === type &&
        c.name.toLowerCase() === cleanName.toLowerCase() &&
        c.id !== editingId
    );

    if (duplicate) {
      showToast("This category already exists.");
      return;
    }

    const finalSubs = addSub();

    if (adoptIds.length > 0 && parentId) {
      showToast(
        "A sub category cannot have sub categories. Clear its main category first."
      );
      return;
    }

    const newId = crypto.randomUUID();
    const ownerId = editingId ?? newId;
    const adopt = (list: Category[]) =>
      adoptIds.length === 0
        ? list
        : list.map(c =>
            adoptIds.includes(c.id) && c.id !== ownerId
              ? { ...c, parentId: ownerId, updatedAt: Date.now() }
              : c
          );

    const parentError = parentProblem(categories, editingId, type, parentId);

    if (parentError) {
      showToast(parentError);
      return;
    }

    // One colour, one category: the charts tell categories apart by colour.
    const clashOwner = colorOwners.get(color.toLowerCase());
    const originalColor = editingId
      ? categories.find(c => c.id === editingId)?.color
      : undefined;

    if (clashOwner && originalColor?.toLowerCase() !== color.toLowerCase()) {
      showToast(
        `That colour is already used by "${clashOwner}". Pick a different colour.`
      );
      return;
    }

    // Entries already filed directly under the chosen main category stay
    // there and still count in its total, but new entries need a sub category.
    const chosenParent = parentId ? categories.find(c => c.id === parentId) : undefined;
    const directEntries =
      chosenParent &&
      chosenParent.id !== categories.find(c => c.id === editingId)?.parentId &&
      !hasChildren(categories, chosenParent.id)
        ? transactions.filter(
            t => t.category === chosenParent.name && t.type === chosenParent.type
          ).length
        : 0;

    if (chosenParent && directEntries > 0) {
      const ok = await confirmAction(
        `"${chosenParent.name}" already has ${directEntries} entr${directEntries === 1 ? "y" : "ies"}. They stay and still count in its total. After this, new entries must use a sub category of "${chosenParent.name}".`,
        { title: "Add a sub category", confirmLabel: "Continue" }
      );

      if (!ok) return;
    }

    if (editingId) {
      const oldCategory = categories.find(c => c.id === editingId);
      if (!oldCategory) return;

      // Only entries of this category's own type are affected, so an income
      // and an expense category that share a name never touch each other.
      const usedBy = transactions.filter(
        t => t.category === oldCategory.name && t.type === oldCategory.type
      );

      const typeChanged = oldCategory.type !== type;

      if (
        typeChanged &&
        (oldCategory.parentId || hasChildren(categories, oldCategory.id))
      ) {
        showToast(
          `"${oldCategory.name}" is part of a main category with sub categories. Move or remove them before changing its type.`
        );
        return;
      }

      if (
        typeChanged &&
        oldCategory.type === "expense" &&
        budgets.some(b => b.category === oldCategory.name)
      ) {
        showToast(
          `"${oldCategory.name}" has budgets. Remove them in Budgets before turning it into an income category.`
        );
        return;
      }

      if (
        typeChanged &&
        oldCategory.type === "income" &&
        pendingPayments.some(p => p.category === oldCategory.name)
      ) {
        showToast(
          `"${oldCategory.name}" is used by pending payments. Change their category in Pending before turning it into an expense category.`
        );
        return;
      }

      if (typeChanged && usedBy.length > 0) {
        const confirmed = await confirmAction(
          `${usedBy.length} transaction${usedBy.length === 1 ? "" : "s"} use "${oldCategory.name}". Changing it from ${oldCategory.type} to ${type} converts all of them to ${type}.`,
          { title: "Change category type", confirmLabel: "Change type", danger: true }
        );

        if (!confirmed) return;
      }

      const now = Date.now();

      const updatedCategories = categories.map(c =>
        c.id === editingId
          ? {
              ...c,
              name: cleanName,
              type,
              color,
              emoji,
              subCategories: finalSubs.length ? finalSubs : undefined,
              parentId: parentId || undefined,
              updatedAt: now
            }
          : c
      );

      // Transactions, budgets, recurring entries and pending payments all store
      // the category name, so the rename has to reach every one of them.
      const renamed = renameCategoryEverywhere({
        old: { name: oldCategory.name, type: oldCategory.type },
        next: { name: cleanName, type },
        transactions,
        budgets,
        recurringEntries,
        pendingPayments,
        now
      });

      onChange(
        adopt(updatedCategories),
        renamed.transactions,
        renamed.budgets,
        renamed.recurringEntries,
        renamed.pendingPayments
      );
    } else {
      const newCategory: Category = {
        id: newId,
        name: cleanName,
        type,
        color,
        icon: "circle",
        emoji: emoji || undefined,
        subCategories: finalSubs.length ? finalSubs : undefined,
        parentId: parentId || undefined,
        updatedAt: Date.now()
      };

      onChange(
        adopt([...categories, newCategory]),
        transactions,
        budgets,
        recurringEntries,
        pendingPayments
      );
    }

    resetForm();
  }

  function editCategory(category: Category) {
    setEditingId(category.id);
    setName(category.name);
    setType(category.type);
    setColor(category.color || colors[0]);
    setEmoji(emojiFor(category.name, categories, category.type));
    setSubs(category.subCategories ?? []);
    setSubInput("");
    setParentId(category.parentId ?? "");
    setAdoptIds([]);
    setShowForm(true);

    requestAnimationFrame(() => {
      const reduce = isReducedMotion();

      document.getElementById("category-form")?.scrollIntoView({
        behavior: reduce ? "auto" : "smooth",
        block: "center"
      });
    });
  }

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

    if (editingId === category.id) resetForm();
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

  const parentOptions = categories.filter(
    c => c.type === type && !c.parentId && c.id !== editingId
  );
  // Existing main categories (same type, no sub categories yet) that can be
  // moved under the category in this form.
  const adoptOptions = parentId
    ? []
    : categories.filter(
        c =>
          c.type === type &&
          !c.parentId &&
          c.id !== editingId &&
          !hasChildren(categories, c.id)
      );
  const editingHasChildren = editingId ? hasChildren(categories, editingId) : false;
  const inPalette = colors.some(item => item.toLowerCase() === color.toLowerCase());
  // A custom colour is shown first, so the picked one is always visible and selected.
  const swatches = inPalette ? colors : [color, ...colors];

  return (
    <section className="category-manager category-redesign cm cm7">
      <div className="cm-tabs" role="group" aria-label="Category type">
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
        <div className="transaction-search">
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

      {showForm ? (
        <form id="category-form" className="cm-form" onSubmit={saveCategory}>
          <div className="cm-form-head">
            <div>
              <span className="category-kicker">
                {editingId ? "Update category" : "New category"}
              </span>
              <h3>{editingId ? "Edit category" : "Add a category"}</h3>
            </div>
            <button
              type="button"
              className="cm-close"
              onClick={resetForm}
              aria-label="Cancel"
            >
              <X size={18} strokeWidth={1.5} />
            </button>
          </div>

          <label htmlFor="category-name">Category name</label>
          <input
            id="category-name"
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="e.g. Freelance, Food, Travel"
            maxLength={40}
            required
          />

          <span className="cm-label" id="category-type-label">
            Category type
          </span>
          <div className="cm-type" role="group" aria-labelledby="category-type-label">
            <button
              type="button"
              className={type === "expense" ? "active" : ""}
              aria-pressed={type === "expense"}
              onClick={() => {
                setType("expense");
                setParentId("");
                setAdoptIds([]);
              }}
            >
              <TrendingDown size={18} strokeWidth={1.5} /> Expense
            </button>
            <button
              type="button"
              className={type === "income" ? "active" : ""}
              aria-pressed={type === "income"}
              onClick={() => {
                setType("income");
                setParentId("");
                setAdoptIds([]);
              }}
            >
              <TrendingUp size={18} strokeWidth={1.5} /> Income
            </button>
          </div>

          <label htmlFor="category-parent">Main category (optional)</label>
          <select
            id="category-parent"
            value={parentId}
            disabled={editingHasChildren}
            onChange={e => setParentId(e.target.value)}
            aria-describedby="category-parent-hint"
          >
            <option value="">None (this is a main category)</option>
            {parentOptions.map(item => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
          <p className="cm-hint" id="category-parent-hint">
            {editingHasChildren
              ? "This category has sub categories, so it cannot be a sub category itself."
              : "Pick a main category to make this a sub category of it. A main category with sub categories is only a heading: entries use its sub categories."}
          </p>

          <label htmlFor="category-sub">Sub categories (optional)</label>
          <div className="cm-sub-add">
            <input
              id="category-sub"
              value={subInput}
              onChange={e => setSubInput(e.target.value)}
              onKeyDown={e => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addSub();
                }
              }}
              placeholder="e.g. Groceries, Snacks"
              maxLength={30}
            />
            <button
              type="button"
              className="mx-btn"
              onClick={addSub}
              aria-label="Add sub category"
            >
              <Plus size={18} strokeWidth={1.5} />
            </button>
          </div>
          {subs.length > 0 && (
            <ul className="cm-sub-chips" aria-label="Sub categories">
              {subs.map(s => (
                <li key={s}>
                  <span>{s}</span>
                  <button
                    type="button"
                    onClick={() => removeSub(s)}
                    aria-label={`Remove ${s}`}
                  >
                    <X size={14} strokeWidth={1.5} />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {adoptOptions.length > 0 && (
            <>
              <span className="cm-label" id="category-adopt-label">
                Move existing categories under this one (optional)
              </span>
              <div
                className="cm-type"
                role="group"
                aria-labelledby="category-adopt-label"
              >
                {adoptOptions.map(item => {
                  const on = adoptIds.includes(item.id);
                  return (
                    <button
                      type="button"
                      key={item.id}
                      className={on ? "active" : ""}
                      aria-pressed={on}
                      onClick={() =>
                        setAdoptIds(prev =>
                          on ? prev.filter(id => id !== item.id) : [...prev, item.id]
                        )
                      }
                    >
                      {on ? <Check size={16} strokeWidth={1.5} /> : null} {item.name}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          <EmojiPicker value={emoji} onChange={setEmoji} label="Emoji (optional)" />

          <span className="cm-label" id="category-color-label">
            Colour
          </span>
          <div
            className="cm-swatches"
            role="group"
            aria-labelledby="category-color-label"
          >
            {swatches.map(swatch => {
              const option = COLOR_OPTIONS.find(
                item => item.hex.toLowerCase() === swatch.toLowerCase()
              );
              const active = swatch.toLowerCase() === color.toLowerCase();
              const owner = colorOwners.get(swatch.toLowerCase());
              const taken = Boolean(owner) && !active;
              const label = option ? option.name : `Custom colour ${swatch}`;

              return (
                <button
                  type="button"
                  key={swatch}
                  className={active ? "active" : ""}
                  style={{ background: swatch }}
                  aria-label={taken ? `${label}, already used by ${owner}` : label}
                  title={taken ? `Already used by ${owner}` : label}
                  aria-pressed={active}
                  disabled={taken}
                  onClick={() => setColor(swatch)}
                />
              );
            })}

            <label className="cm-custom-color">
              <input
                type="color"
                value={asPickerValue(color)}
                aria-label="Pick any colour"
                onChange={event => {
                  const picked = event.target.value;
                  const owner = colorOwners.get(picked.toLowerCase());

                  if (owner) {
                    showToast(
                      `That colour is already used by "${owner}". Pick a different colour.`
                    );
                    return;
                  }

                  setColor(picked);
                }}
              />
            </label>
          </div>

          <button
            className="category-submit cm-submit mx-btn mx-btn--primary mx-btn--block"
            type="submit"
          >
            {editingId ? (
              <Check size={18} strokeWidth={1.5} />
            ) : (
              <Plus size={18} strokeWidth={1.5} />
            )}
            {editingId ? "Save changes" : "Add category"}
          </button>
        </form>
      ) : (
        <button
          type="button"
          className="cm-add mx-btn mx-btn--primary mx-btn--block"
          onClick={openAddForm}
        >
          <Plus size={18} strokeWidth={1.5} /> Add {view} category
        </button>
      )}

      {items.length ? (
        <div className="cm-list mx-card">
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
                    onClick={() => editCategory(category)}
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
    </section>
  );
}
