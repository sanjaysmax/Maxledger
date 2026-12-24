import type { PaymentReceipt, PendingPayment } from "../../types";
import type { PendingPaymentEdit } from "./pendingEdit";
import { remainingAmount } from "./pendingMath";
import { isValidIsoDate, parseMoney } from "../money/validation";

/**
 * Reads and checks the Pending forms. The checks and their messages are the
 * ones the tab always used; they moved here so the sheets share them.
 * Nothing here changes how money is added up.
 */

const text = (form: FormData, key: string): string => String(form.get(key) || "");

/** What the shared fields (add and edit) hold, read from a form. */
export interface PendingFields {
  customerName: string;
  /** Null when the amount is empty or not above 0. */
  expectedAmount: number | null;
  expectedDate: string;
  eventAttendedDate: string;
  clientName: string;
  location: string;
  inTime: string;
  outTime: string;
  notes: string;
  /** As typed. The caller decides what an unknown name means. */
  category: string;
}

export function readPendingFields(form: FormData): PendingFields {
  return {
    customerName: text(form, "customerName").trim(),
    expectedAmount: parseMoney(form.get("expectedAmount")),
    expectedDate: text(form, "expectedDate"),
    eventAttendedDate: text(form, "eventAttendedDate"),
    clientName: text(form, "clientName").trim(),
    location: text(form, "location").trim(),
    inTime: text(form, "inTime"),
    outTime: text(form, "outTime"),
    notes: text(form, "notes").trim(),
    category: text(form, "category")
  };
}

export type FormResult<T> = T | { error: string };

export const isFormError = <T extends object>(
  result: FormResult<T>
): result is { error: string } => "error" in result;

/** A new pending payment from the add form, or the message to show. */
export function newPaymentFromFields(
  fields: PendingFields,
  context: { pickCategory: (name: string) => string; id: string; now: number }
): FormResult<{ payment: PendingPayment }> {
  if (!fields.customerName) return { error: "Enter a name." };

  if (fields.expectedAmount === null) return { error: "Enter an amount above 0." };

  if (
    (fields.expectedDate && !isValidIsoDate(fields.expectedDate)) ||
    (fields.eventAttendedDate && !isValidIsoDate(fields.eventAttendedDate))
  ) {
    return { error: "Enter valid dates." };
  }

  return {
    payment: {
      id: context.id,
      customerName: fields.customerName,
      expectedAmount: fields.expectedAmount,
      expectedDate: fields.expectedDate,
      eventAttendedDate: fields.eventAttendedDate || undefined,
      clientName: fields.clientName || undefined,
      location: fields.location || undefined,
      inTime: fields.inTime || undefined,
      outTime: fields.outTime || undefined,
      category: context.pickCategory(fields.category),
      status: "pending",
      receipts: [],
      notes: fields.notes,
      createdAt: context.now,
      updatedAt: context.now
    }
  };
}

/** The edit form's values as a PendingPaymentEdit. pendingEditProblem checks them. */
export function editChangesFromFields(fields: PendingFields): PendingPaymentEdit {
  return {
    customerName: fields.customerName,
    expectedAmount: fields.expectedAmount ?? 0,
    expectedDate: fields.expectedDate,
    eventAttendedDate: fields.eventAttendedDate,
    clientName: fields.clientName,
    location: fields.location,
    inTime: fields.inTime,
    outTime: fields.outTime,
    category: fields.category.trim(),
    notes: fields.notes
  };
}

/** A received payment from the Record received form, or the message to show. */
export function receiptFromForm(
  form: FormData,
  payment: PendingPayment,
  context: {
    pickCategory: (name: string) => string;
    id: string;
    today: string;
    formatMoney: (amount: number) => string;
  }
): FormResult<{ receipt: PaymentReceipt; category: string }> {
  const amount = parseMoney(form.get("amount"));
  const method = text(form, "method") || "Other";
  const notes = text(form, "notes").trim();
  const receivedDate = text(form, "receivedDate");
  const category = context.pickCategory(text(form, "category"));
  const remaining = remainingAmount(payment);

  if (amount === null) return { error: "Enter an amount above 0." };

  if (amount > remaining) {
    return { error: `Only ${context.formatMoney(remaining)} is still due.` };
  }

  // The money may have arrived earlier, but never in the future.
  if (!isValidIsoDate(receivedDate) || receivedDate > context.today) {
    return { error: "Choose the date you received it. It cannot be in the future." };
  }

  return {
    receipt: { id: context.id, amount, method, receivedDate, notes },
    category
  };
}
