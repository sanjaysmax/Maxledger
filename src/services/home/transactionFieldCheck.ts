import {
  TRANSACTION_FIELD_ORDER,
  validateAmount,
  validateCategory,
  validateDate,
  validateOptionalDate,
  validateTitle,
  type TransactionFieldName
} from "./transactionFormRules";
import type { Category, TransactionType } from "../../types";

export type FieldCheckContext = {
  categories: Category[];
  formType: TransactionType;
  // A category the edited entry already has stays valid even if it was removed.
  editingCategory?: string;
};

/** Validates one field. Disabled (payment-locked) fields are never checked. */
export function checkTransactionField(
  name: TransactionFieldName,
  form: HTMLFormElement,
  context: FieldCheckContext
): string {
  const element = form.elements.namedItem(name);

  if (
    !(element instanceof HTMLInputElement || element instanceof HTMLSelectElement) ||
    element.disabled
  ) {
    return "";
  }

  switch (name) {
    case "amount":
      return validateAmount(element.value);
    case "title":
      return validateTitle(element.value);
    case "category":
      return validateCategory(
        Boolean(element.value) &&
          (context.categories.some(
            item => item.name === element.value && item.type === context.formType
          ) ||
            element.value === context.editingCategory)
      );
    case "date":
      return validateDate(element.value);
    case "eventAttendedDate":
      return validateOptionalDate(element.value);
  }
}

export function isTransactionFieldName(name: string): name is TransactionFieldName {
  return (TRANSACTION_FIELD_ORDER as string[]).includes(name);
}

/** The name of the form control an event came from, or "" for anything else. */
export function fieldNameOf(target: EventTarget): string {
  return target instanceof HTMLInputElement ||
    target instanceof HTMLSelectElement ||
    target instanceof HTMLTextAreaElement
    ? target.name
    : "";
}
