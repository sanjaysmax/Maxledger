import { useCallback, useEffect, useRef, useState } from "react";
import type { Category, PendingPayment, PaymentReceipt } from "../../types";
import { splitClients } from "../../services/cash/clientList";
import { entryCategories } from "../../services/categories/categoryTree";
import { labelWithEmoji } from "../../services/categories/emoji";
import { today } from "../../services/money/format";
import {
  pendingEditProblem,
  type PendingPaymentEdit
} from "../../services/pending/pendingEdit";
import {
  editChangesFromFields,
  isFormError,
  newPaymentFromFields,
  readPendingFields,
  receiptFromForm
} from "../../services/pending/pendingForm";
import {
  DEFAULT_INCOME_CATEGORY,
  rupees as money
} from "../../services/pending/pendingView";

/** Which form sheet is open. */
type SheetState = { kind: "add" } | { kind: "receive" | "edit"; id: string } | null;

interface Input {
  payments: PendingPayment[];
  categories: Category[];
  onChange: (payments: PendingPayment[]) => void;
  onReceive: (paymentId: string, receipt: PaymentReceipt, category?: string) => void;
  onEdit: (paymentId: string, changes: PendingPaymentEdit) => void;
}

/** The add, receive and edit sheets: which one is open and what saving it does. */
export function usePendingSheets({
  payments,
  categories,
  onChange,
  onReceive,
  onEdit
}: Input) {
  const [sheet, setSheet] = useState<SheetState>(null);
  const [newClients, setNewClients] = useState<string[]>([]);
  const [editClients, setEditClients] = useState<string[]>([]);
  const receiveLock = useRef(false);
  const [paidCheck, setPaidCheck] = useState<number | null>(null);
  // The newest payments, so openEditForm never changes and the memoised cards
  // are not redrawn because of it.
  const latest = useRef(payments);

  useEffect(() => {
    latest.current = payments;
  });

  // Only one sheet is open at a time. The sheet closes itself (Back button,
  // Escape, scrim, Cancel) and then calls closeSheet.
  function openAddForm() {
    setNewClients([]);
    setSheet({ kind: "add" });
  }

  const openReceiveForm = useCallback((id: string) => {
    setSheet({ kind: "receive", id });
  }, []);

  const openEditForm = useCallback((id: string) => {
    setEditClients(splitClients(latest.current.find(item => item.id === id)?.clientName));
    setSheet({ kind: "edit", id });
  }, []);

  const closeSheet = useCallback(() => setSheet(null), []);

  // "Pending payment" stays the default, then the person's own income categories.
  const incomeCategoryNames = [
    DEFAULT_INCOME_CATEGORY,
    ...entryCategories(categories, "income")
      .filter(item => item.name !== DEFAULT_INCOME_CATEGORY)
      .map(item => item.name)
  ];

  // A name that is not in the list falls back to the default.
  const pickCategory = (name: string) =>
    incomeCategoryNames.includes(name) ? name : DEFAULT_INCOME_CATEGORY;

  // Keeps a payment's saved category in the list even if that category was deleted later.
  const categoryOptionsFor = (payment: PendingPayment) =>
    payment.category && !incomeCategoryNames.includes(payment.category)
      ? [...incomeCategoryNames, payment.category]
      : incomeCategoryNames;

  // The category name with its emoji, for dropdowns. The saved value stays the plain name.
  const categoryLabel = (name: string) => labelWithEmoji(name, categories, "income");

  // The three sheet handlers return the message to show, or null once saved.
  function submitAdd(form: FormData): string | null {
    const result = newPaymentFromFields(readPendingFields(form), {
      pickCategory,
      id: crypto.randomUUID(),
      now: Date.now()
    });

    if (isFormError(result)) return result.error;

    onChange([result.payment, ...payments]);
    return null;
  }

  function submitReceive(id: string, form: FormData): string | null {
    const payment = payments.find(item => item.id === id);

    if (!payment) return "This payment is no longer in the list.";

    const result = receiptFromForm(form, payment, {
      pickCategory,
      id: crypto.randomUUID(),
      today: today(),
      formatMoney: money
    });

    if (isFormError(result)) return result.error;

    if (receiveLock.current) return null;
    receiveLock.current = true;
    window.setTimeout(() => {
      receiveLock.current = false;
    }, 800);

    onReceive(id, result.receipt, result.category);
    setPaidCheck(Date.now());
    return null;
  }

  function submitEdit(id: string, form: FormData): string | null {
    const payment = payments.find(item => item.id === id);

    if (!payment) return "This payment is no longer in the list.";

    const changes = editChangesFromFields(readPendingFields(form));
    const problem = pendingEditProblem(payment, changes);

    if (problem) return problem;

    onEdit(id, changes);
    return null;
  }

  // The payment the receive or edit sheet is about.
  const sheetPayment =
    sheet && sheet.kind !== "add"
      ? payments.find(item => item.id === sheet.id)
      : undefined;

  return {
    sheet,
    sheetPayment,
    newClients,
    setNewClients,
    editClients,
    setEditClients,
    paidCheck,
    clearPaidCheck: () => setPaidCheck(null),
    openAddForm,
    openReceiveForm,
    openEditForm,
    closeSheet,
    incomeCategoryNames,
    categoryOptionsFor,
    categoryLabel,
    submitAdd,
    submitReceive,
    submitEdit
  };
}
