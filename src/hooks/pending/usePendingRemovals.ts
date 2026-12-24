import { useCallback, useEffect, useRef } from "react";
import type { PendingPayment } from "../../types";
import { confirmAction } from "../../services/ui/confirm";

interface Input {
  payments: PendingPayment[];
  onChange: (payments: PendingPayment[]) => void;
  onDelete: (paymentId: string) => void;
}

/** Cancelling and deleting a pending payment, each after a yes. */
export function usePendingRemovals({ payments, onChange, onDelete }: Input) {
  // The newest payments and callbacks, so the card handlers below never change
  // and the memoised cards are not redrawn because of them.
  const latest = useRef({ payments, onChange, onDelete });

  useEffect(() => {
    latest.current = { payments, onChange, onDelete };
  });

  const cancelPayment = useCallback(async (id: string) => {
    const { payments: current, onChange: save } = latest.current;
    const payment = current.find(item => item.id === id);
    if (!payment) return;

    const confirmed = await confirmAction(
      `Cancel the pending payment for ${payment.customerName}? Money already received stays recorded.`,
      {
        title: "Cancel payment",
        confirmLabel: "Cancel payment",
        cancelLabel: "Keep",
        danger: true
      }
    );

    if (!confirmed) return;

    // Read again: the list may have changed while the question was open.
    save(
      latest.current.payments.map(item =>
        item.id === id ? { ...item, status: "cancelled", updatedAt: Date.now() } : item
      )
    );
  }, []);

  const deletePayment = useCallback(async (id: string) => {
    const payment = latest.current.payments.find(item => item.id === id);
    if (!payment) return;

    const count = payment.receipts.length;

    const message =
      count > 0
        ? `Permanently delete the payment for ${payment.customerName}? ` +
          `This also removes its ${count} received payment${count === 1 ? "" : "s"} ` +
          `and the matching income ${count === 1 ? "entry" : "entries"} from your transactions.`
        : `Permanently delete the payment for ${payment.customerName}?`;

    const confirmed = await confirmAction(message, {
      title: "Delete payment",
      confirmLabel: "Delete",
      cancelLabel: "Keep",
      danger: true
    });

    if (!confirmed) return;

    latest.current.onDelete(id);
  }, []);

  return { cancelPayment, deletePayment };
}
