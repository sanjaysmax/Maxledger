import type { Budget, Category } from "../../types";
import { categoryPath } from "../../services/categories/categoryTree";

/** The sheet's fields. Read back with FormData, so each input keeps its name. */
export default function BudgetFields({
  categories,
  budget
}: {
  categories: Category[];
  budget?: Budget;
}) {
  const editing = budget !== undefined;
  const current = categories.find(
    c => c.name === budget?.category && c.type === "expense"
  );

  return (
    <>
      <div className="mx-field">
        <label htmlFor="budget-sheet-category">Budget category</label>
        {/* Changing the category would make a different budget, so it is locked. */}
        <select
          id="budget-sheet-category"
          name="category"
          defaultValue={budget?.category ?? "Overall"}
          disabled={editing}
        >
          {editing ? (
            <option value={budget.category}>
              {budget.category === "Overall"
                ? "Overall monthly budget"
                : current
                  ? categoryPath(categories, current)
                  : budget.category}
            </option>
          ) : (
            <>
              <option value="Overall">Overall monthly budget</option>
              {categories
                .filter(item => item.type === "expense")
                .map(item => (
                  <option key={item.id} value={item.name}>
                    {categoryPath(categories, item)}
                  </option>
                ))}
            </>
          )}
        </select>
      </div>

      <div className="mx-field">
        <label htmlFor="budget-sheet-amount">Budget amount (₹)</label>
        <input
          id="budget-sheet-amount"
          name="amount"
          type="number"
          min="1"
          step={budget && !Number.isInteger(budget.amount) ? "any" : "1"}
          inputMode="numeric"
          defaultValue={budget ? String(budget.amount) : undefined}
          placeholder="Enter amount"
          required
        />
      </div>

      <p className="form-hint">
        Saving again for the same category and month updates its amount.
      </p>
    </>
  );
}
