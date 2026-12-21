import { useId, useMemo, useState } from "react";
import { Check, Plus, TrendingDown, TrendingUp, X } from "lucide-react";
import type {
  Budget,
  Category,
  PendingPayment,
  RecurringEntry,
  Transaction
} from "../types";
import { renameCategoryEverywhere } from "../services/categoryRename";
import { confirmAction } from "../services/confirm";
import { emojiFor } from "../services/emoji";
import { hasChildren, parentProblem } from "../services/categoryTree";
import EmojiPicker from "./EmojiPicker";
import PendingSheet from "./PendingSheet";

const MAX_SUBS = 30;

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

type CategoryType = "income" | "expense";

interface Draft {
  name: string;
  type: CategoryType;
  parentId: string;
  adoptIds: string[];
  emoji: string;
  subs: string[];
  subInput: string;
  color: string;
}

interface Props {
  /** The category being edited, or null to add a new one. */
  editing: Category | null;
  /** The tab that was showing: a new category starts as this type. */
  initialType: CategoryType;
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
  onClosed: () => void;
}

/**
 * The add / edit category form as a bottom sheet. The screen gives it a new
 * `key` each time it opens, so the form always starts fresh. Every message
 * is shown inside the sheet, where it stays until the person fixes it.
 */
export default function CategorySheet({
  editing,
  initialType,
  categories,
  transactions,
  budgets,
  recurringEntries,
  pendingPayments,
  onChange,
  onClosed
}: Props) {
  const editingId = editing?.id ?? null;
  const ids = useId();

  const [draft, setDraft] = useState<Draft>(() => {
    if (editing) {
      return {
        name: editing.name,
        type: editing.type,
        parentId: editing.parentId ?? "",
        adoptIds: [],
        emoji: emojiFor(editing.name, categories, editing.type),
        subs: editing.subCategories ?? [],
        subInput: "",
        color: editing.color || PALETTE[0]
      };
    }

    // First palette colour no other category uses (all are taken: start from the first).
    const taken = new Set(categories.map(item => (item.color || "").toLowerCase()));

    return {
      name: "",
      type: initialType,
      parentId: "",
      adoptIds: [],
      emoji: "",
      subs: [],
      subInput: "",
      color: PALETTE.find(item => !taken.has(item.toLowerCase())) ?? PALETTE[0]
    };
  });

  const [subError, setSubError] = useState("");
  const [colorError, setColorError] = useState("");

  const { name, type, parentId, adoptIds, emoji, subs, subInput, color } = draft;

  const patch = (next: Partial<Draft>) => setDraft(current => ({ ...current, ...next }));

  // Colours other categories already use (lower case), with the category's name.
  // The category being edited does not count against itself.
  const colorOwners = useMemo(() => {
    const owners = new Map<string, string>();

    categories.forEach(item => {
      if (item.id !== editingId && item.color)
        owners.set(item.color.toLowerCase(), item.name);
    });

    return owners;
  }, [categories, editingId]);

  const parentOptions = useMemo(
    () => categories.filter(c => c.type === type && !c.parentId && c.id !== editingId),
    [categories, type, editingId]
  );

  // Existing main categories (same type, no sub categories yet) that can be
  // moved under the category in this form.
  const adoptOptions = useMemo(
    () =>
      parentId
        ? []
        : categories.filter(
            c =>
              c.type === type &&
              !c.parentId &&
              c.id !== editingId &&
              !hasChildren(categories, c.id)
          ),
    [categories, type, parentId, editingId]
  );

  const editingHasChildren = editingId ? hasChildren(categories, editingId) : false;
  const inPalette = PALETTE.some(item => item.toLowerCase() === color.toLowerCase());
  // A custom colour is shown first, so the picked one is always visible and selected.
  const swatches = inPalette ? PALETTE : [color, ...PALETTE];

  /** The sub category list with the typed name added, or the reason it cannot be. */
  function withTypedSub(): { list: string[]; error: string } {
    const clean = subInput.trim().replace(/\s+/g, " ");

    if (!clean) return { list: subs, error: "" };

    if (subs.some(s => s.toLowerCase() === clean.toLowerCase())) {
      return { list: subs, error: "This sub category already exists." };
    }

    if (subs.length >= MAX_SUBS) {
      return {
        list: subs,
        error: `A category can have up to ${MAX_SUBS} sub categories.`
      };
    }

    return { list: [...subs, clean], error: "" };
  }

  function addSub() {
    const { list, error } = withTypedSub();

    setSubError(error);

    if (!error) patch({ subs: list, subInput: "" });
  }

  function removeSub(subName: string) {
    // Only the category being edited can have entries to protect.
    const inUse = editing
      ? transactions.filter(
          t =>
            t.category === editing.name &&
            t.type === editing.type &&
            t.subCategory === subName
        ).length
      : 0;

    if (inUse > 0) {
      setSubError(
        `"${subName}" is used by ${inUse} transaction${inUse === 1 ? "" : "s"}. Change those transactions first.`
      );
      return;
    }

    setSubError("");
    patch({ subs: subs.filter(s => s !== subName) });
  }

  function pickCustomColor(picked: string) {
    const owner = colorOwners.get(picked.toLowerCase());

    if (owner) {
      setColorError(
        `That colour is already used by "${owner}". Pick a different colour.`
      );
      return;
    }

    setColorError("");
    patch({ color: picked });
  }

  /**
   * Returns the message to show in the sheet, null once the category is saved,
   * or undefined when the person cancelled a question and the sheet stays as it was.
   */
  async function save(): Promise<string | null | undefined> {
    const cleanName = name.trim().replace(/\s+/g, " ");

    if (!cleanName) return "Enter a category name.";

    const duplicate = categories.some(
      c =>
        c.type === type &&
        c.name.toLowerCase() === cleanName.toLowerCase() &&
        c.id !== editingId
    );

    if (duplicate) return "This category already exists.";

    const typed = withTypedSub();

    if (typed.error) return typed.error;

    const finalSubs = typed.list;

    if (adoptIds.length > 0 && parentId) {
      return "A sub category cannot have sub categories. Clear its main category first.";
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

    if (parentError) return parentError;

    // One colour, one category: the charts tell categories apart by colour.
    const clashOwner = colorOwners.get(color.toLowerCase());
    const originalColor = editing?.color;

    if (clashOwner && originalColor?.toLowerCase() !== color.toLowerCase()) {
      return `That colour is already used by "${clashOwner}". Pick a different colour.`;
    }

    // Entries already filed directly under the chosen main category stay
    // there and still count in its total, but new entries need a sub category.
    const chosenParent = parentId ? categories.find(c => c.id === parentId) : undefined;
    const directEntries =
      chosenParent &&
      chosenParent.id !== editing?.parentId &&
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

      // Cancelling keeps the sheet open, with the form as it was.
      if (!ok) return undefined;
    }

    if (editing) {
      const oldCategory = categories.find(c => c.id === editing.id);

      if (!oldCategory) return "This category no longer exists.";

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
        return `"${oldCategory.name}" is part of a main category with sub categories. Move or remove them before changing its type.`;
      }

      if (
        typeChanged &&
        oldCategory.type === "expense" &&
        budgets.some(b => b.category === oldCategory.name)
      ) {
        return `"${oldCategory.name}" has budgets. Remove them in Budgets before turning it into an income category.`;
      }

      if (
        typeChanged &&
        oldCategory.type === "income" &&
        pendingPayments.some(p => p.category === oldCategory.name)
      ) {
        return `"${oldCategory.name}" is used by pending payments. Change their category in Pending before turning it into an expense category.`;
      }

      if (typeChanged && usedBy.length > 0) {
        const confirmed = await confirmAction(
          `${usedBy.length} transaction${usedBy.length === 1 ? "" : "s"} use "${oldCategory.name}". Changing it from ${oldCategory.type} to ${type} converts all of them to ${type}.`,
          { title: "Change category type", confirmLabel: "Change type", danger: true }
        );

        if (!confirmed) return undefined;
      }

      const now = Date.now();

      const updatedCategories = categories.map(c =>
        c.id === editing.id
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

    return null;
  }

  return (
    <PendingSheet
      title={editing ? `Edit ${editing.name}` : "Add category"}
      submitLabel={editing ? "Save changes" : "Add category"}
      onSubmit={save}
      onClosed={onClosed}
    >
      <div className="cm-sheet">
        <div className="mx-field">
          <label htmlFor={`${ids}-name`}>Category name</label>
          <input
            id={`${ids}-name`}
            value={name}
            onChange={e => patch({ name: e.target.value })}
            placeholder="e.g. Freelance, Food, Travel"
            maxLength={40}
            aria-required="true"
            autoComplete="off"
          />
        </div>

        <div className="mx-field" data-dirty-on-click>
          <span className="cm-sheet__label" id={`${ids}-type`}>
            Category type
          </span>
          <div className="cm-type" role="group" aria-labelledby={`${ids}-type`}>
            {(["expense", "income"] as const).map(option => (
              <button
                type="button"
                key={option}
                className={type === option ? "active" : ""}
                aria-pressed={type === option}
                onClick={() => patch({ type: option, parentId: "", adoptIds: [] })}
              >
                {option === "expense" ? (
                  <TrendingDown size={18} strokeWidth={1.5} aria-hidden="true" />
                ) : (
                  <TrendingUp size={18} strokeWidth={1.5} aria-hidden="true" />
                )}
                {option === "expense" ? "Expense" : "Income"}
              </button>
            ))}
          </div>
        </div>

        <div className="mx-field">
          <label htmlFor={`${ids}-parent`}>Main category (optional)</label>
          <select
            id={`${ids}-parent`}
            value={parentId}
            disabled={editingHasChildren}
            onChange={e => patch({ parentId: e.target.value })}
            aria-describedby={`${ids}-parent-hint`}
          >
            <option value="">None (this is a main category)</option>
            {parentOptions.map(item => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
          <p className="cm-hint" id={`${ids}-parent-hint`}>
            {editingHasChildren
              ? "This category has sub categories, so it cannot be a sub category itself."
              : "Pick a main category to make this a sub category of it. A main category with sub categories is only a heading: entries use its sub categories."}
          </p>
        </div>

        <div className="mx-field" data-dirty-on-click>
          <label htmlFor={`${ids}-sub`}>Sub categories (optional)</label>
          <div className="cm-sub-add">
            <input
              id={`${ids}-sub`}
              value={subInput}
              onChange={e => {
                setSubError("");
                patch({ subInput: e.target.value });
              }}
              onKeyDown={e => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addSub();
                }
              }}
              placeholder="e.g. Groceries, Snacks"
              maxLength={30}
              autoComplete="off"
              aria-describedby={subError ? `${ids}-sub-error` : undefined}
            />
            <button
              type="button"
              className="mx-btn"
              onClick={addSub}
              aria-label="Add sub category"
            >
              <Plus size={18} strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>
          {subError && (
            <p className="cm-sheet__error" id={`${ids}-sub-error`} role="alert">
              {subError}
            </p>
          )}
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
                    <X size={14} strokeWidth={1.5} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {adoptOptions.length > 0 && (
          <div className="mx-field" data-dirty-on-click>
            <span className="cm-sheet__label" id={`${ids}-adopt`}>
              Move existing categories under this one (optional)
            </span>
            <div className="cm-adopt" role="group" aria-labelledby={`${ids}-adopt`}>
              {adoptOptions.map(item => {
                const on = adoptIds.includes(item.id);

                return (
                  <button
                    type="button"
                    key={item.id}
                    className={on ? "active" : ""}
                    aria-pressed={on}
                    onClick={() =>
                      patch({
                        adoptIds: on
                          ? adoptIds.filter(id => id !== item.id)
                          : [...adoptIds, item.id]
                      })
                    }
                  >
                    {on ? <Check size={16} strokeWidth={1.5} aria-hidden="true" /> : null}
                    {item.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div data-dirty-on-click>
          <EmojiPicker
            value={emoji}
            onChange={next => patch({ emoji: next })}
            label="Emoji (optional)"
          />
        </div>

        <div className="mx-field" data-dirty-on-click>
          <span className="cm-sheet__label" id={`${ids}-color`}>
            Colour
          </span>
          <div className="cm-swatches" role="group" aria-labelledby={`${ids}-color`}>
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
                  onClick={() => {
                    setColorError("");
                    patch({ color: swatch });
                  }}
                />
              );
            })}

            <label className="cm-custom-color">
              <input
                type="color"
                value={asPickerValue(color)}
                aria-label="Pick any colour"
                onChange={event => pickCustomColor(event.target.value)}
              />
            </label>
          </div>
          {colorError && (
            <p className="cm-sheet__error" role="alert">
              {colorError}
            </p>
          )}
        </div>
      </div>
    </PendingSheet>
  );
}
