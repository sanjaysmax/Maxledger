import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useBackClose } from "../../hooks/shared/useBackClose";
import { memberPending } from "../../services/cash/distributionMath";
import { money, today } from "../../services/money/format";
import { isReducedMotion } from "../../services/ui/motionPref";
import { SHEET_OUT_MS } from "../../services/ui/motionTimings";
import {
  paymentAmountMessage,
  paymentDateMessage,
  planRecordPayment
} from "../../services/cash/cashPaymentEdits";
import { checkPaymentAmount } from "../../services/money/amountInput";
import { walletLeft, walletTransaction } from "../../services/cash/walletPayment";
import type { WalletEntriesHandler } from "../../hooks/cash/useCashEventActions";
import type { CashDistribution, Transaction } from "../../types";

interface Props {
  distributions: CashDistribution[];
  eventId: string;
  memberId: string;
  /** What the amount field shows when the sheet opens (the pending amount). */
  initialAmount: string;
  onDistributionsChange: (items: CashDistribution[]) => void;
  /** Set to record money got back for this wallet payment instead of a payment. */
  receivePaymentId?: string;
  transactions: Transaction[];
  onWalletEntries: WalletEntriesHandler;
  /** Called once the sheet has finished closing: the screen then stops showing it. */
  onClosed: () => void;
}

/**
 * Record Payment: a bottom sheet, the same as the add / edit transaction sheet.
 * It is shown only while a payment is being recorded and keeps its own typed
 * text, error and exit animation. The screen gives it a new `key` each time it
 * opens, so it always starts fresh.
 */
export default function CashPaymentSheet({
  distributions,
  eventId,
  memberId,
  initialAmount,
  onDistributionsChange,
  receivePaymentId,
  transactions,
  onWalletEntries,
  onClosed
}: Props) {
  const [amount, setAmount] = useState(initialAmount);
  const [date, setDate] = useState(today());
  const [note, setNote] = useState("");
  const [closing, setClosing] = useState(false);
  const [error, setError] = useState("");
  const [dateError, setDateError] = useState("");
  const closeTimer = useRef<number | undefined>(undefined);
  // True once the person changes anything: a tap on the dim area then keeps the sheet open.
  const dirty = useRef(false);
  // A second tap while the sheet slides out must not save twice.
  const saved = useRef(false);
  const sheetRef = useRef<HTMLFormElement>(null);

  /**
   * Closes the sheet. Saved data is never held back: by the time this runs the
   * payment is already in state. Only the 160 ms exit plays (faster than the
   * 280 ms open); with reduced motion the sheet goes at once.
   */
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

  // The effects below always call the latest close().
  const closeRef = useRef(close);

  useEffect(() => {
    closeRef.current = close;
  });

  // While the sheet is open: focus moves into it (amount selected), the page
  // behind does not scroll, Escape closes it, Tab stays inside it, and focus
  // goes back to the Pay button when it closes.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";

    const amountField =
      sheetRef.current?.querySelector<HTMLInputElement>("#cash-payment-amount");

    if (amountField) {
      amountField.focus({ preventScroll: true });
      amountField.select();
    } else {
      sheetRef.current?.focus({ preventScroll: true });
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeRef.current();
        return;
      }

      const sheet = sheetRef.current;

      if (event.key !== "Tab" || !sheet) return;

      const focusable = Array.from(
        sheet.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled)")
      );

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

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;

      if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  // Never leave an exit timer behind if the sheet goes away.
  useEffect(() => {
    return () => {
      if (closeTimer.current !== undefined) {
        window.clearTimeout(closeTimer.current);
      }
    };
  }, []);

  // The phone's Back button closes the payment sheet.
  useBackClose(true, close);

  const receiving = receivePaymentId !== undefined;
  const payEvent = distributions.find(item => item.id === eventId);
  const payMember = payEvent?.members.find(item => item.id === memberId);
  const receivePayment = payMember?.payments?.find(item => item.id === receivePaymentId);
  const left = receivePayment
    ? (walletLeft(receivePayment.id, receivePayment.amount, transactions) ?? 0)
    : 0;

  function showError(message: string) {
    setError(message);
    sheetRef.current?.querySelector<HTMLInputElement>("#cash-payment-amount")?.focus();
  }

  function showDateError(message: string) {
    setDateError(message);
    sheetRef.current?.querySelector<HTMLInputElement>("#cash-payment-date")?.focus();
  }

  function saveReceived() {
    if (saved.current || !payEvent || !payMember || !receivePayment) return;

    const checked = checkPaymentAmount(amount, left);

    if (checked.amount === null || checked.message) {
      showError(checked.message);
      return;
    }

    const dateMessage = paymentDateMessage(date, today(), true);

    if (dateMessage) {
      showDateError(dateMessage);
      return;
    }

    saved.current = true;
    onWalletEntries([
      walletTransaction({
        type: "income",
        event: payEvent,
        memberName: payMember.memberName,
        paymentId: receivePayment.id,
        amount: checked.amount,
        date,
        note,
        now: Date.now(),
        id: crypto.randomUUID()
      })
    ]);
    close();
  }

  function savePayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (receiving) saveReceived();
    else record(false);
  }

  function record(fromWallet: boolean) {
    if (saved.current) return;

    const paymentId = crypto.randomUUID();
    const plan = planRecordPayment({
      distributions,
      eventId,
      memberId,
      rawAmount: amount,
      paidDate: date,
      today: today(),
      note,
      now: Date.now(),
      id: paymentId
    });

    if (plan.kind === "invalid") {
      showError(plan.message);
      return;
    }

    if (plan.kind === "invalid-date") {
      showDateError(plan.message);
      return;
    }

    if (plan.kind === "missing") return;

    saved.current = true;

    const paidEvent = plan.distributions.find(item => item.id === eventId);
    const member = paidEvent?.members.find(item => item.id === memberId);
    const payment = member?.payments.find(item => item.id === paymentId);

    if (fromWallet && paidEvent && member && payment) {
      onWalletEntries(
        [
          walletTransaction({
            type: "expense",
            event: paidEvent,
            memberName: member.memberName,
            paymentId,
            amount: payment.amount,
            date: payment.paidDate,
            note,
            now: Date.now(),
            id: crypto.randomUUID()
          })
        ],
        plan.distributions
      );
    } else {
      onDistributionsChange(plan.distributions);
    }

    close();
  }

  const checkAmount = (raw: string) =>
    receiving
      ? checkPaymentAmount(raw, left).message
      : paymentAmountMessage(distributions, eventId, memberId, raw);

  if (!payEvent || !payMember) return null;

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
        className="mx-sheet mx-form-sheet cx-pay-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cash-payment-title"
        aria-describedby="cash-payment-sub"
        tabIndex={-1}
        noValidate
        onSubmit={savePayment}
      >
        <span className="mx-sheet__handle" aria-hidden="true" />

        <div className="form-heading">
          <div>
            <h3 id="cash-payment-title" className="mx-sheet__title">
              {receiving ? "Payment received" : "Record Payment"}
            </h3>
            <p id="cash-payment-sub" className="cx-pay-sub">
              {payMember.memberName} · {payEvent.eventName} ·{" "}
              {receiving ? "To receive" : "Pending"}{" "}
              {money(receiving ? left : memberPending(payMember))}
            </p>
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

        <div className="mx-field mx-field--amount">
          <label htmlFor="cash-payment-amount">Amount (₹)</label>
          <div className="mx-amount-field">
            <span className="mx-amount-field__symbol" aria-hidden="true">
              ₹
            </span>
            <input
              id="cash-payment-amount"
              className="home-amount-input"
              inputMode="decimal"
              value={amount}
              aria-invalid={error ? true : undefined}
              aria-describedby="cash-payment-amount-error"
              onChange={e => {
                dirty.current = true;
                setAmount(e.target.value);

                // Check while typing only once an error is showing, so it clears when fixed.
                if (error) setError(checkAmount(e.target.value));
              }}
              onBlur={() => setError(checkAmount(amount))}
            />
          </div>
          <p
            id="cash-payment-amount-error"
            className="mx-field-error"
            aria-live="polite"
            data-empty={error ? undefined : "true"}
          >
            {error}
          </p>
        </div>

        <div className="mx-field">
          <label htmlFor="cash-payment-date">Date</label>
          <input
            id="cash-payment-date"
            type="date"
            value={date}
            max={today()}
            aria-invalid={dateError ? true : undefined}
            aria-describedby="cash-payment-date-error"
            onChange={e => {
              dirty.current = true;
              setDate(e.target.value);

              // Clear or update a showing error as soon as the date changes.
              if (dateError) {
                setDateError(paymentDateMessage(e.target.value, today(), receiving));
              }
            }}
          />
          <p
            id="cash-payment-date-error"
            className="mx-field-error"
            aria-live="polite"
            data-empty={dateError ? undefined : "true"}
          >
            {dateError}
          </p>
        </div>

        <div className="mx-field">
          <label htmlFor="cash-payment-note">Reference note (optional)</label>
          <input
            id="cash-payment-note"
            value={note}
            onChange={e => {
              dirty.current = true;
              setNote(e.target.value);
            }}
          />
        </div>

        <div className="cx-pay-actions">
          <button type="button" className="cx-pay-cancel" onClick={close}>
            Cancel
          </button>
          <button type="submit" className="submit-button">
            {receiving ? "Save Received" : "Save Payment"}
          </button>
        </div>

        {!receiving && (
          <button type="button" className="submit-button" onClick={() => record(true)}>
            Payment from my wallet
          </button>
        )}
      </form>
    </div>,
    document.body
  );
}
