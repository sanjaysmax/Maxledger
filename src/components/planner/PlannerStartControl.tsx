import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import MoneyText from "../shared/MoneyText";
import { formatDate, moneyFromPaise } from "../../services/money/format";
import { fromPaise } from "../../services/money/money";
import {
  formatAmountInput,
  parseStartAmount,
  type PlannerStart
} from "../../services/planner/plannerStart";

/** Characters that count when placing the caret (commas are added and removed). */
const COUNTED = /[0-9.-]/;

interface Props {
  start: PlannerStart | null;
  today: string;
  /** Balance from recorded transactions. Never changed by this control. */
  actualPaise: number;
  /** Balance the forecast is using right now. */
  currentPaise: number;
  closingPaise: number;
  closingDate: string;
  canUndo: boolean;
  onApply: (paise: number) => void;
  onReset: () => void;
  onUndo: () => void;
}

/**
 * Lets the person start the forecast from their own amount (a what-if).
 * Collapsed by default: one row. Opens an inline form on tap.
 */
export default function PlannerStartControl(props: Props) {
  const { start, today, actualPaise, currentPaise, closingPaise, closingDate, canUndo } =
    props;

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [touched, setTouched] = useState(false);

  const input = useRef<HTMLInputElement>(null);
  const changeButton = useRef<HTMLButtonElement>(null);
  const caretAfter = useRef<number | null>(null);

  const parsed = parseStartAmount(draft);
  // Never red while someone is still typing: only after they leave the field or press Apply.
  const showError = touched && parsed === null;
  const custom = start !== null;
  const stale = start !== null && start.setOn !== "" && start.setOn !== today;

  // Open with the current amount selected, so typing replaces it.
  useEffect(() => {
    if (editing) input.current?.select();
  }, [editing]);

  // Keep the caret in the same place after commas are added or removed.
  useLayoutEffect(() => {
    const target = caretAfter.current;
    const field = input.current;

    if (target === null || !field) return;

    caretAfter.current = null;

    let seen = 0;
    let pos = 0;

    while (pos < draft.length && seen < target) {
      if (COUNTED.test(draft[pos])) seen += 1;
      pos += 1;
    }

    field.setSelectionRange(pos, pos);
  }, [draft]);

  const open = () => {
    setDraft(formatAmountInput(String(fromPaise(currentPaise))));
    setTouched(false);
    setEditing(true);
  };

  const close = () => {
    setEditing(false);
    window.setTimeout(() => changeButton.current?.focus(), 0);
  };

  const change = (event: ChangeEvent<HTMLInputElement>) => {
    const field = event.currentTarget;
    const before = field.value.slice(0, field.selectionStart ?? field.value.length);

    caretAfter.current = before.split("").filter(char => COUNTED.test(char)).length;
    setDraft(formatAmountInput(field.value));
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();

    if (parsed === null) {
      setTouched(true);
      input.current?.focus();
      return;
    }

    props.onApply(parsed);
    close();
  };

  const reset = () => {
    props.onReset();
    close();
  };

  const help = showError
    ? draft.trim() === ""
      ? "Enter an amount in rupees, like 100 or 250.50."
      : "That doesn’t look like an amount. Use digits only, like 100 or 250.50."
    : parsed !== null
      ? `Projected on ${formatDate(closingDate)}: ${moneyFromPaise(closingPaise + parsed - currentPaise)}`
      : "Only the forecast changes. Your records and Home totals stay as they are.";

  return (
    <div className="pl-start" data-custom={custom ? "true" : "false"}>
      <div className="pl-start-summary">
        <div>
          <small>Forecast starts from your balance today</small>

          <strong>
            <MoneyText text={moneyFromPaise(currentPaise)} />
            <span className="pl-start-tag">
              {custom ? "Your amount" : "Recorded balance"}
            </span>
          </strong>

          {start && (
            <small className="pl-start-meta">
              Recorded balance {moneyFromPaise(actualPaise)} is unchanged.
              {stale
                ? ` You set this on ${formatDate(start.setOn)}. Update it if your cash has changed.`
                : ""}
            </small>
          )}
        </div>

        {!editing && (
          <button
            ref={changeButton}
            type="button"
            className="mx-chip"
            aria-expanded={false}
            aria-controls="pl-start-form"
            aria-label={custom ? "Edit starting amount" : "Change starting amount"}
            onClick={open}
          >
            {custom ? "Edit" : "Change"}
          </button>
        )}
      </div>

      {canUndo && !editing && (
        <p className="pl-start-undo" role="status">
          Back to your recorded balance.
          <button type="button" onClick={props.onUndo}>
            Undo
          </button>
        </p>
      )}

      {editing && (
        <form
          id="pl-start-form"
          className="pl-start-editor"
          noValidate
          onSubmit={submit}
          onKeyDown={event => {
            if (event.key === "Escape") close();
          }}
        >
          <label htmlFor="pl-start-input">How much do you have today?</label>

          <div className="pl-start-field">
            <span aria-hidden="true">₹</span>
            <input
              ref={input}
              id="pl-start-input"
              name="startAmount"
              type="text"
              inputMode="decimal"
              enterKeyHint="done"
              autoComplete="off"
              spellCheck={false}
              value={draft}
              placeholder="e.g. 100…"
              aria-invalid={showError ? true : undefined}
              aria-describedby="pl-start-help"
              onChange={change}
              onBlur={() => {
                if (draft.trim() !== "") setTouched(true);
              }}
            />
          </div>

          <div className="pl-start-quick" role="group" aria-label="Quick amounts">
            <button type="button" className="mx-chip" onClick={() => setDraft("0")}>
              ₹0
            </button>

            <button
              type="button"
              className="mx-chip"
              onClick={() => setDraft(formatAmountInput(String(fromPaise(actualPaise))))}
            >
              Recorded {moneyFromPaise(actualPaise)}
            </button>
          </div>

          <p
            id="pl-start-help"
            className={showError ? "pl-start-help pl-start-bad" : "pl-start-help"}
            aria-live="polite"
          >
            {help}
          </p>

          <div className="pl-start-actions">
            <button type="submit" className="pl-start-apply">
              Apply
            </button>

            <button type="button" className="mx-chip" onClick={close}>
              Cancel
            </button>

            {custom && (
              <button type="button" className="pl-start-reset" onClick={reset}>
                Use recorded balance
              </button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
