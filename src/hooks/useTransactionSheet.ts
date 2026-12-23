import {
  useRef,
  useState,
  type Dispatch,
  type FocusEvent,
  type FormEvent,
  type KeyboardEvent,
  type SetStateAction
} from "react";
import { entryCategories, hasChildren } from "../services/categoryTree";
import { round2 as roundMoney } from "../services/money";
import { isReducedMotion } from "../services/motionPref";
import { SHEET_OUT_MS } from "../services/motionTimings";
import { trapTab } from "../services/sheetKeys";
import {
  checkTransactionField,
  fieldNameOf,
  isTransactionFieldName
} from "../services/transactionFieldCheck";
import {
  TRANSACTION_FIELD_ORDER,
  onlyErrors,
  validateAmount,
  validateCategory,
  validateDate,
  validateOptionalDate,
  validateTitle,
  type TransactionFieldErrors
} from "../services/transactionFormRules";
import type { AppData, Transaction, TransactionType } from "../types";
import { useBackClose } from "./useBackClose";
import { useSheetLifecycle } from "./useSheetLifecycle";

/** The add / edit entry sheet: what is typed, checking it and saving it. */
export function useTransactionSheet({
  data,
  setData,
  snapshotList
}: {
  data: AppData;
  setData: Dispatch<SetStateAction<AppData>>;
  snapshotList: () => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formType, setFormType] = useState<TransactionType>("income");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [selectedSub, setSelectedSub] = useState("");

  // Inline field errors (shown under each field) and the sheet's exit state.
  const [fieldErrors, setFieldErrors] = useState<TransactionFieldErrors>({});
  const [sheetClosing, setSheetClosing] = useState(false);
  const closeTimerRef = useRef<number | undefined>(undefined);
  // True once the person has changed anything in the sheet. A tap on the dim
  // area then does not close it, so half-typed work is not lost by accident.
  const sheetDirtyRef = useRef(false);
  const savingRef = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [saveCheck, setSaveCheck] = useState<number | null>(null);

  useBackClose(showForm, closeForm);
  useSheetLifecycle(showForm, formRef, closeTimerRef);

  const editingTransaction = data.transactions.find(item => item.id === editingId);

  const linkedLock = Boolean(editingTransaction?.paymentId);

  // Sub categories of the chosen category. A sub category an old entry still
  // has, but that was removed from the category, stays selectable so saving
  // the entry never silently drops it.
  const formSubOptions = (() => {
    const names = [
      ...(data.categories.find(c => c.name === selectedCategory && c.type === formType)
        ?.subCategories ?? [])
    ];
    if (selectedSub && !names.includes(selectedSub)) names.push(selectedSub);
    return names;
  })();

  // A main category that has sub categories is a heading: entries use its sub categories.
  const availableCategories = entryCategories(data.categories, formType);

  function openAddFormOfType(type: TransactionType) {
    const firstCategory = entryCategories(data.categories, type)[0];

    cancelSheetClose();
    sheetDirtyRef.current = false;
    setFieldErrors({});
    setEditingId(null);
    setFormType(type);
    setSelectedCategory(firstCategory?.name || "");
    setSelectedSub("");
    setShowForm(true);
  }

  function openAddForm() {
    openAddFormOfType("income");
  }

  function openEditForm(item: Transaction) {
    cancelSheetClose();
    sheetDirtyRef.current = false;
    setFieldErrors({});
    setEditingId(item.id);
    setFormType(item.type);
    setSelectedCategory(item.category);
    setSelectedSub(item.subCategory || "");
    setShowForm(true);
  }

  // A tap on the dim area closes the sheet only if nothing was changed.
  function handleScrimClick() {
    if (sheetDirtyRef.current) {
      formRef.current?.focus({ preventScroll: true });
      return;
    }

    closeForm();
  }

  function cancelSheetClose() {
    if (closeTimerRef.current !== undefined) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = undefined;
    }

    setSheetClosing(false);
  }

  /**
   * Closes the add / edit sheet. Saved data is never held back: by the time
   * this runs the change is already in state. Only the exit animation (160 ms,
   * faster than the 280 ms open) plays before the sheet is removed. With
   * reduced motion it is removed at once.
   */
  function closeForm() {
    if (closeTimerRef.current !== undefined) return;

    sheetDirtyRef.current = false;
    setFieldErrors({});

    const finish = () => {
      closeTimerRef.current = undefined;
      setSheetClosing(false);
      setEditingId(null);
      setShowForm(false);
    };

    if (isReducedMotion()) {
      finish();
      return;
    }

    setSheetClosing(true);
    closeTimerRef.current = window.setTimeout(finish, SHEET_OUT_MS);
  }

  function changeFormType(type: TransactionType) {
    sheetDirtyRef.current = true;
    setFieldErrors(current => ({ ...current, category: undefined }));
    setFormType(type);

    const firstCategory = entryCategories(data.categories, type)[0];

    setSelectedCategory(firstCategory?.name || "");
    setSelectedSub("");
  }

  /** Shows the errors, and moves focus to the first field that has one. */
  function showFieldErrors(errors: TransactionFieldErrors) {
    const found = onlyErrors(errors);

    setFieldErrors(found);

    const first = TRANSACTION_FIELD_ORDER.find(name => found[name]);

    if (first) {
      formRef.current
        ?.querySelector<HTMLElement>(`[name="${first}"]`)
        ?.focus({ preventScroll: false });
    }
  }

  function saveTransaction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (savingRef.current) return;

    const form = new FormData(event.currentTarget);
    const title = String(form.get("title") || "").trim();

    const titleError = validateTitle(title);

    if (titleError) {
      showFieldErrors({ title: titleError });
      return;
    }

    // Rows slide to make room for, or close the gap after, this save.
    snapshotList();

    const now = Date.now();

    // Payment-linked income stays in sync with its pending payment:
    // only the name can change.
    if (editingId && editingTransaction?.paymentId) {
      savingRef.current = true;

      setData(current => ({
        ...current,
        transactions: current.transactions.map(item =>
          item.id === editingId ? { ...item, title, updatedAt: now } : item
        )
      }));

      closeForm();
      setSaveCheck(Date.now());
      window.setTimeout(() => {
        savingRef.current = false;
      }, 600);
      return;
    }

    const category = String(form.get("category") || "").trim();
    const subCategory = String(form.get("subCategory") || "").trim() || undefined;
    const type = form.get("type") === "expense" ? "expense" : "income";
    const rawAmount = Number(form.get("amount"));
    const amount = roundMoney(rawAmount);
    const date = String(form.get("date") || "");

    // A heading-only main category cannot take a new entry. An entry that
    // already has it (saved before it got sub categories) may keep it.
    const chosen = data.categories.find(
      item => item.name === category && item.type === type
    );

    const categoryExists =
      Boolean(chosen && !hasChildren(data.categories, chosen.id)) ||
      category === editingTransaction?.category;

    const optionalDateValue =
      type === "income" ? String(form.get("eventAttendedDate") || "") : "";

    const errors: TransactionFieldErrors = {
      amount: validateAmount(String(form.get("amount") ?? "")),
      category: validateCategory(Boolean(category) && categoryExists),
      date: validateDate(date),
      eventAttendedDate: validateOptionalDate(optionalDateValue)
    };

    if (Object.keys(onlyErrors(errors)).length > 0) {
      showFieldErrors(errors);
      return;
    }

    const eventAttendedDate = optionalDateValue || undefined;

    savingRef.current = true;

    if (editingId) {
      setData(current => ({
        ...current,
        transactions: current.transactions.map(item =>
          item.id === editingId
            ? {
                ...item,
                title,
                category,
                subCategory,
                amount,
                type,
                date,
                eventAttendedDate,
                // The form no longer edits this; keep what an existing
                // entry already has (e.g. set by a pending payment receipt).
                paymentDate: type === "income" ? item.paymentDate : undefined,
                updatedAt: now
              }
            : item
        )
      }));
    } else {
      const transaction: Transaction = {
        id: crypto.randomUUID(),
        title,
        category,
        subCategory,
        amount,
        type,
        date,
        eventAttendedDate,
        createdAt: now,
        updatedAt: now
      };

      setData(current => ({
        ...current,
        transactions: [transaction, ...current.transactions]
      }));
    }

    closeForm();
    setSaveCheck(Date.now());

    window.setTimeout(() => {
      savingRef.current = false;
    }, 600);
  }

  // Check a field when the person leaves it, not while they are still typing.
  function handleFormBlur(event: FocusEvent<HTMLFormElement>) {
    const name = fieldNameOf(event.target);

    if (!isTransactionFieldName(name)) return;

    const message = checkTransactionField(name, event.currentTarget, {
      categories: data.categories,
      formType,
      editingCategory: editingTransaction?.category
    });

    setFieldErrors(current => ({ ...current, [name]: message || undefined }));
  }

  // Once a field shows an error, re-check it as it changes so the message
  // clears the moment the value is fixed.
  function handleFormChange(event: FormEvent<HTMLFormElement>) {
    sheetDirtyRef.current = true;

    const name = fieldNameOf(event.target);

    if (!isTransactionFieldName(name) || !fieldErrors[name]) return;

    const message = checkTransactionField(name, event.currentTarget, {
      categories: data.categories,
      formType,
      editingCategory: editingTransaction?.category
    });

    setFieldErrors(current => ({ ...current, [name]: message || undefined }));
  }

  // Escape closes the sheet. Tab stays inside it while it is open.
  function handleSheetKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.stopPropagation();
      closeForm();
      return;
    }

    if (event.key !== "Tab" || !formRef.current) return;

    trapTab(event, formRef.current);
  }

  return {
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
  };
}
