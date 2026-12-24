import { useId } from "react";
import { Check, Plus, TrendingDown, TrendingUp, X } from "lucide-react";
import {
  useCategoryForm,
  type CategoryFormInput
} from "../../hooks/categories/useCategoryForm";
import { COLOR_OPTIONS, asPickerValue } from "../../services/categories/categoryColors";
import EmojiPicker from "../shared/EmojiPicker";
import PendingSheet from "../shared/PendingSheet";

type Props = CategoryFormInput & { onClosed: () => void };

/**
 * The add / edit category form as a bottom sheet. The screen gives it a new
 * `key` each time it opens, so the form always starts fresh. Every message
 * is shown inside the sheet, where it stays until the person fixes it.
 */
export default function CategorySheet({ onClosed, ...input }: Props) {
  const { editing } = input;
  const ids = useId();
  const { values, patch, options, sub, colors, save } = useCategoryForm(input);
  const { name, type, parentId, adoptIds, emoji, subs, subInput, color } = values;
  const { parentOptions, adoptOptions, editingHasChildren } = options;
  const { subError, clearSubError, addSub, removeSub } = sub;
  const { colorError, colorOwners, swatches, pickSwatch, pickCustomColor } = colors;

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
                clearSubError();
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
                  onClick={() => pickSwatch(swatch)}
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
