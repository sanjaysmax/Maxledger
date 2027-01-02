import { useMemo, useState } from "react";
import type {
  Budget,
  Category,
  PendingPayment,
  RecurringEntry,
  Transaction
} from "../../types";
import { PALETTE } from "../../services/categories/categoryColors";
import { renameCategoryEverywhere } from "../../services/categories/categoryRename";
import { hasChildren, parentProblem } from "../../services/categories/categoryTree";
import { confirmAction } from "../../services/ui/confirm";
import { emojiFor } from "../../services/categories/emoji";
import { useLatest } from "../shared/useLatest";

const MAX_SUBS = 30;

export type CategoryType = "income" | "expense";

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

export interface CategoryFormInput {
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
}

/** The category form: what is typed, the choices offered and how it is saved. */
export function useCategoryForm({
  editing,
  initialType,
  categories,
  transactions,
  budgets,
  recurringEntries,
  pendingPayments,
  onChange
}: CategoryFormInput) {
  const editingId = editing?.id ?? null;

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

  const latest = useLatest({
    save,
    lists: [categories, transactions, budgets, recurringEntries, pendingPayments]
  });

  /** True when the data changed since this save started. */
  function isStale(): boolean {
    return [categories, transactions, budgets, recurringEntries, pendingPayments].some(
      (list, i) => {
        const now = latest.current.lists[i];
        return now !== list && (now.length > 0 || list.length > 0);
      }
    );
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
      // Check everything again on the new data, and ask again.
      if (isStale()) return latest.current.save();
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
        if (isStale()) return latest.current.save();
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

  const clearSubError = () => setSubError("");

  function pickSwatch(swatch: string) {
    setColorError("");
    patch({ color: swatch });
  }

  return {
    values: { name, type, parentId, adoptIds, emoji, subs, subInput, color },
    patch,
    options: { parentOptions, adoptOptions, editingHasChildren },
    sub: { subError, clearSubError, addSub, removeSub },
    colors: { colorError, colorOwners, swatches, pickSwatch, pickCustomColor },
    save
  };
}
