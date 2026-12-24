import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode
} from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useBackClose } from "../../hooks/shared/useBackClose";
import { useSheetLifecycle } from "../../hooks/shared/useSheetLifecycle";
import { isReducedMotion } from "../../services/ui/motionPref";
import { SHEET_OUT_MS } from "../../services/ui/motionTimings";

interface Props {
  title: string;
  /** A short line under the title, e.g. who the payment is from. */
  subtitle?: string;
  submitLabel: string;
  /**
   * Saves the form. Returns the message to show, or null when it was saved.
   * It may return a promise (for a save that asks "are you sure?" first): the
   * sheet then waits, ignores a second tap, and closes only once it resolves.
   * A promise may also resolve undefined: the person cancelled that question,
   * so the sheet stays open as it was, with no message.
   */
  onSubmit: (form: FormData) => string | null | Promise<string | null | undefined>;
  /** Called once the sheet has finished closing: the screen then stops showing it. */
  onClosed: () => void;
  children: ReactNode;
}

const FOCUSABLE = [
  "button:not(:disabled)",
  "input:not(:disabled):not([type='hidden'])",
  "select:not(:disabled)",
  "textarea:not(:disabled)",
  "a[href]",
  "[tabindex]:not([tabindex='-1'])"
].join(", ");

/**
 * A Pending form as a bottom sheet, the same markup and motion as the add / edit
 * transaction sheet and Record Payment. Shown only while a form is open; the
 * screen gives it a new `key` each time, so it always starts fresh.
 */
export default function PendingSheet({
  title,
  subtitle,
  submitLabel,
  onSubmit,
  onClosed,
  children
}: Props) {
  const [closing, setClosing] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const alive = useRef(true);
  const closeTimer = useRef<number | undefined>(undefined);
  const saved = useRef(false);
  // True once the person changes anything: a tap on the dim area then keeps the sheet open.
  const dirty = useRef(false);
  const sheetRef = useRef<HTMLFormElement | null>(null);
  const errorRef = useRef<HTMLParagraphElement | null>(null);
  const titleId = useId();
  const subId = useId();

  /** Closes the sheet. Only the 160 ms exit plays; with reduced motion it goes at once. */
  function close() {
    if (closeTimer.current !== undefined) return;

    dirty.current = false;

    const finish = () => {
      closeTimer.current = undefined;
      onClosed();
    };

    if (isReducedMotion()) {
      finish();
      return;
    }

    setClosing(true);
    closeTimer.current = window.setTimeout(finish, SHEET_OUT_MS);
  }

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // The listeners below always call the latest close().
  const closeRef = useRef(close);

  useEffect(() => {
    closeRef.current = close;
  });

  // Focus moves in, the page behind stops scrolling, focus returns to the opener.
  // data-mode="add" lets the Record received amount field take focus.
  useSheetLifecycle(true, sheetRef, closeTimer);

  // The phone's Back button closes the sheet.
  useBackClose(true, close);

  // Escape closes the sheet and Tab stays inside it.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // A confirm dialog on top has already handled this key.
      if (event.defaultPrevented) return;

      if (event.key === "Escape") {
        closeRef.current();
        return;
      }

      const sheet = sheetRef.current;

      if (event.key !== "Tab" || !sheet) return;

      const focusable = Array.from(sheet.querySelectorAll<HTMLElement>(FOCUSABLE));

      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (event.shiftKey && (active === first || active === sheet)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  // A new message scrolls into view, since the sheet can be taller than the screen.
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ block: "nearest" });
  }, [error]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (saved.current || savingRef.current) return;

    // Read the form now: it is gone from the event once we wait.
    const result = onSubmit(new FormData(event.currentTarget));

    if (typeof result === "string" || result === null) {
      finish(result);
      return;
    }

    savingRef.current = true;
    setSaving(true);

    result
      .catch(() => "Could not save. Please try again.")
      .then(message => {
        savingRef.current = false;

        if (!alive.current) return;

        setSaving(false);
        finish(message);
      });
  }

  function finish(message: string | null | undefined) {
    if (message === undefined) return;

    if (message) {
      setError(message);
      return;
    }

    saved.current = true;
    setError("");
    close();
  }

  return createPortal(
    <div className="mx-sheet-layer" data-closing={closing ? "true" : undefined}>
      <div
        className="mx-scrim"
        aria-hidden="true"
        onClick={() => {
          // A tap on the dim area closes the sheet only if nothing was changed.
          if (dirty.current) {
            sheetRef.current?.focus({ preventScroll: true });
          } else {
            close();
          }
        }}
      />

      <form
        ref={sheetRef}
        className="mx-sheet mx-form-sheet pp-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={subtitle ? subId : undefined}
        aria-busy={saving || undefined}
        data-mode="add"
        tabIndex={-1}
        onSubmit={submit}
        onChange={() => {
          dirty.current = true;
        }}
        onClick={event => {
          // Ticking a client or picking a colour is a button tap, not a field change.
          if (
            (event.target as HTMLElement).closest(".client-picker, [data-dirty-on-click]")
          ) {
            dirty.current = true;
          }
        }}
      >
        <span className="mx-sheet__handle" aria-hidden="true" />

        <div className="form-heading">
          <div>
            <h3 id={titleId} className="mx-sheet__title">
              {title}
            </h3>
            {subtitle && (
              <p id={subId} className="pp-sheet__sub">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label="Close"
            onClick={close}
          >
            <X size={18} strokeWidth={1.5} />
          </button>
        </div>

        {error && (
          <p ref={errorRef} className="form-error" role="alert">
            {error}
          </p>
        )}

        {children}

        <div className="pp-sheet__actions">
          <button type="button" className="pp-sheet__cancel" onClick={close}>
            Cancel
          </button>
          <button
            type="submit"
            className="submit-button"
            aria-disabled={saving || undefined}
          >
            {submitLabel}
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
}
