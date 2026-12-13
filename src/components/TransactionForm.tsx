import type { FocusEvent, FormEvent, Ref } from "react";
import { ArrowDownLeft, ArrowUpRight, X } from "lucide-react";
import { categoryPath } from "../services/categoryTree";
import { labelWithEmoji } from "../services/emoji";
import type { TransactionFieldErrors } from "../services/transactionFormRules";
import type { Category, Transaction, TransactionType } from "../types";

type Props = {
  formRef: Ref<HTMLFormElement>;
  formType: TransactionType;
  /** True while an existing entry is being edited (even if it was just removed by a sync). */
  isEditing: boolean;
  /** The transaction being edited, or undefined when adding a new one. */
  editingTransaction: Transaction | undefined;
  /** True for income that came from a pending payment: most fields are locked. */
  linkedLock: boolean;
  fieldErrors: TransactionFieldErrors;
  categories: Category[];
  /** Categories that can be picked for the current type. */
  availableCategories: Category[];
  subOptions: string[];
  selectedCategory: string;
  selectedSub: string;
  onCategoryChange: (name: string) => void;
  onSubChange: (name: string) => void;
  onTypeChange: (type: TransactionType) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onBlur: (event: FocusEvent<HTMLFormElement>) => void;
  onChange: (event: FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
};

/**
 * The add / edit transaction form. Moved out of App.tsx unchanged: it only
 * shows what App gives it, and App keeps the saving, checking and the sheet
 * around it (backdrop, closing, back button).
 */
export default function TransactionForm({
  formRef,
  formType,
  isEditing,
  editingTransaction,
  linkedLock,
  fieldErrors,
  categories,
  availableCategories,
  subOptions,
  selectedCategory,
  selectedSub,
  onCategoryChange,
  onSubChange,
  onTypeChange,
  onSubmit,
  onBlur,
  onChange,
  onClose
}: Props) {
  function renderFieldError(id: string, message: string | undefined) {
    // The line is always rendered and always has room (see 50-forms.css), so an
    // error appearing never pushes the fields or the Save button down.
    return (
      <p
        id={id}
        className="mx-field-error"
        aria-live="polite"
        data-empty={message ? undefined : "true"}
      >
        {message}
      </p>
    );
  }

  return (
    <form
      ref={formRef}
      className="transaction-form home-form mx-sheet mx-form-sheet"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-sheet-title"
      tabIndex={-1}
      data-type={formType}
      data-mode={isEditing ? "edit" : "add"}
      noValidate
      onSubmit={onSubmit}
      onBlur={onBlur}
      onChange={onChange}
    >
      <span className="mx-sheet__handle" aria-hidden="true" />

      <div className="form-heading">
        <h3 id="tx-sheet-title" className="mx-sheet__title">
          {isEditing ? "Edit transaction" : "New transaction"}
        </h3>

        <button
          type="button"
          className="icon-button"
          onClick={onClose}
          aria-label="Close form"
        >
          <X size={18} strokeWidth={1.5} />
        </button>
      </div>

      {linkedLock && (
        <p className="form-note">
          This income came from a pending payment, so its amount, date, type and category
          are locked to keep the payment balance correct. You can still rename it. To
          change the amount, delete this entry (its receipt is removed too) and record the
          payment again.
        </p>
      )}

      <input type="hidden" name="type" value={formType} disabled={linkedLock} />

      <div className="mx-field mx-field--amount">
        <label htmlFor="tx-amount">Amount (₹)</label>
        <div className="mx-amount-field">
          <span className="mx-amount-field__symbol" aria-hidden="true">
            ₹
          </span>
          <input
            id="tx-amount"
            className="home-amount-input"
            name="amount"
            type="number"
            inputMode="decimal"
            min="0.01"
            step="0.01"
            placeholder="0.00"
            defaultValue={editingTransaction?.amount ?? ""}
            disabled={linkedLock}
            required
            aria-invalid={fieldErrors.amount ? true : undefined}
            aria-describedby={fieldErrors.amount ? "tx-amount-error" : undefined}
          />
        </div>
        {renderFieldError("tx-amount-error", fieldErrors.amount)}
      </div>

      <div className="type-toggle" role="group" aria-label="Transaction type">
        <button
          type="button"
          className={formType === "income" ? "active income" : ""}
          aria-pressed={formType === "income"}
          disabled={linkedLock}
          onClick={() => onTypeChange("income")}
        >
          <ArrowDownLeft size={18} strokeWidth={1.5} /> Income
        </button>
        <button
          type="button"
          className={formType === "expense" ? "active expense" : ""}
          aria-pressed={formType === "expense"}
          disabled={linkedLock}
          onClick={() => onTypeChange("expense")}
        >
          <ArrowUpRight size={18} strokeWidth={1.5} /> Expense
        </button>
      </div>

      <div className="mx-field">
        <label htmlFor="tx-transaction-name">Transaction name</label>
        <input
          id="tx-transaction-name"
          name="title"
          placeholder="e.g. Event payment"
          defaultValue={editingTransaction?.title || ""}
          maxLength={100}
          required
          aria-invalid={fieldErrors.title ? true : undefined}
          aria-describedby={fieldErrors.title ? "tx-title-error" : undefined}
        />
        {renderFieldError("tx-title-error", fieldErrors.title)}
      </div>

      <div className="form-two-col">
        <div className="mx-field">
          <label htmlFor="tx-category">Category</label>
          <select
            id="tx-category"
            name="category"
            value={selectedCategory}
            disabled={linkedLock}
            onChange={event => onCategoryChange(event.target.value)}
            required
            aria-invalid={fieldErrors.category ? true : undefined}
            aria-describedby={fieldErrors.category ? "tx-category-error" : undefined}
          >
            {editingTransaction &&
              !availableCategories.some(
                category => category.name === editingTransaction.category
              ) && (
                <option value={editingTransaction.category}>
                  {labelWithEmoji(
                    editingTransaction.category,
                    categories,
                    editingTransaction.type
                  )}
                </option>
              )}

            {availableCategories.map(category => (
              <option key={category.id} value={category.name}>
                {category.parentId
                  ? categoryPath(categories, category)
                  : labelWithEmoji(category.name, categories, category.type)}
              </option>
            ))}
          </select>
          {renderFieldError("tx-category-error", fieldErrors.category)}
        </div>

        {subOptions.length > 0 && (
          <div className="mx-field">
            <label htmlFor="tx-subcategory">Sub category</label>
            <select
              id="tx-subcategory"
              name="subCategory"
              value={selectedSub}
              disabled={linkedLock}
              onChange={event => onSubChange(event.target.value)}
            >
              <option value="">None</option>
              {subOptions.map(name => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="mx-field">
          <label htmlFor="tx-date">Date</label>
          <input
            id="tx-date"
            name="date"
            type="date"
            disabled={linkedLock}
            defaultValue={
              editingTransaction?.date ||
              new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
                .toISOString()
                .slice(0, 10)
            }
            required
            aria-invalid={fieldErrors.date ? true : undefined}
            aria-describedby={fieldErrors.date ? "tx-date-error" : undefined}
          />
          {renderFieldError("tx-date-error", fieldErrors.date)}
        </div>
      </div>

      {formType === "income" && (
        <div className="mx-field">
          <label htmlFor="tx-event-attended-date-optional">
            Event attended date (optional)
          </label>
          <input
            id="tx-event-attended-date-optional"
            name="eventAttendedDate"
            type="date"
            disabled={linkedLock}
            defaultValue={editingTransaction?.eventAttendedDate || ""}
            aria-invalid={fieldErrors.eventAttendedDate ? true : undefined}
            aria-describedby={
              fieldErrors.eventAttendedDate ? "tx-event-date-error" : undefined
            }
          />
          {renderFieldError("tx-event-date-error", fieldErrors.eventAttendedDate)}
        </div>
      )}

      <button className="submit-button" type="submit">
        {isEditing ? "Update transaction" : "Save transaction"}
      </button>
    </form>
  );
}
