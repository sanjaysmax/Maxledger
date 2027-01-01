import type { AppData, PaymentReceipt, Transaction } from "../../types";
import { round2, subMoney, sumMoney } from "../money/money";
import { isValidIsoDate } from "../money/validation";

/**
 * The rules that move money between pending payments and income entries.
 *
 * They are plain functions of the saved data, so they can be tested without
 * the app. A rule that refuses an action returns the data it was given
 * unchanged (the same object), so nothing is saved and nothing re-renders.
 */

export interface ReceiveContext {
  /** Current time in milliseconds. */
  now: number;
  /** Today's date, YYYY-MM-DD. A receipt cannot be dated after it. */
  today: string;
  /** Makes the id of the income entry created for the receipt. */
  newId: () => string;
}

/** A fast double tap on "Receive" within this time counts as one tap. */
const DOUBLE_TAP_MS = 3000;

/**
 * Records money received against a pending payment and creates the matching
 * income entry. Refused (data returned unchanged) when the payment is missing
 * or cancelled, the receipt was already applied, its date is not a real day or
 * is in the future, the amount is not above zero, the amount is more than is
 * still owed, or an identical entry was created moments ago.
 */
export function receivePayment(
  current: AppData,
  paymentId: string,
  receipt: PaymentReceipt,
  category: string | undefined,
  context: ReceiveContext
): AppData {
  const payment = current.pendingPayments.find(item => item.id === paymentId);

  // Cancelled payments never accept money, whatever the UI shows.
  if (!payment || payment.status === "cancelled") return current;

  // The same receipt can never be applied twice.
  if (payment.receipts.some(item => item.id === receipt.id)) return current;

  // Money can be recorded for an earlier day, but the date must be a real day
  // and not in the future.
  if (!isValidIsoDate(receipt.receivedDate) || receipt.receivedDate > context.today) {
    return current;
  }

  const amount = round2(receipt.amount);
  const alreadyReceived = sumMoney(payment.receipts.map(item => item.amount));
  const remaining = subMoney(payment.expectedAmount, alreadyReceived);

  if (!Number.isFinite(amount) || amount <= 0 || amount > remaining) {
    return current;
  }

  // A fast double tap creates a second receipt with a new id. Treat an
  // identical income entry created moments ago as the same tap.
  const looksLikeDoubleTap = current.transactions.some(
    item =>
      item.paymentId === paymentId &&
      item.amount === amount &&
      context.now - item.createdAt < DOUBLE_TAP_MS
  );

  if (looksLikeDoubleTap) return current;

  const safeReceipt: PaymentReceipt = { ...receipt, amount };

  const updatedPayment = {
    ...payment,
    receipts: [...payment.receipts, safeReceipt],
    updatedAt: context.now
  };

  const incomeTransaction: Transaction = {
    id: context.newId(),
    title: `Payment received - ${payment.customerName}`,
    category: category?.trim() || payment.category || "Pending payment",
    amount,
    type: "income",
    date: safeReceipt.receivedDate,
    eventAttendedDate: payment.eventAttendedDate || undefined,
    paymentDate: safeReceipt.receivedDate,
    notes: safeReceipt.notes,
    paymentId: payment.id,
    receiptId: safeReceipt.id,
    // Keeps the event card's "to receive" in step.
    walletPaymentId: payment.walletPaymentId,
    createdAt: context.now,
    updatedAt: context.now
  };

  return {
    ...current,
    pendingPayments: current.pendingPayments.map(item =>
      item.id === paymentId ? updatedPayment : item
    ),
    transactions: [incomeTransaction, ...current.transactions]
  };
}

/**
 * Deletes one transaction. If it was created by a received payment, that
 * receipt is removed from the payment as well, so the payment owes the money
 * again. The id is remembered as deleted so another device cannot bring it
 * back. Returns null when there is no such transaction.
 */
export function deleteTransactionEntry(
  current: AppData,
  id: string,
  now: number
): { data: AppData; label: string } | null {
  const removed = current.transactions.find(item => item.id === id);

  if (!removed) return null;

  const linked = Boolean(removed.paymentId && removed.receiptId);

  // Deleting a wallet expense also drops its pending entry, unless money already came in.
  const unused = current.pendingPayments.find(
    payment =>
      removed.type === "expense" &&
      removed.walletPaymentId !== undefined &&
      payment.walletPaymentId === removed.walletPaymentId &&
      payment.receipts.length === 0
  );

  return {
    data: {
      ...current,
      transactions: current.transactions.filter(item => item.id !== id),
      pendingPayments: linked
        ? current.pendingPayments.map(payment =>
            payment.id === removed.paymentId
              ? {
                  ...payment,
                  receipts: payment.receipts.filter(
                    receipt => receipt.id !== removed.receiptId
                  ),
                  updatedAt: now
                }
              : payment
          )
        : unused
          ? current.pendingPayments.filter(payment => payment !== unused)
          : current.pendingPayments,
      deletedTransactionIds: [
        ...new Set([
          ...(current.deletedTransactionIds || []),
          id,
          ...(unused ? [unused.id] : [])
        ])
      ]
    },
    label: removed.paymentId ? "Payment entry deleted" : "Transaction deleted"
  };
}

/**
 * Deletes a pending payment together with the income entries its received
 * payments created. All their ids are remembered as deleted. Returns null
 * when there is no such payment.
 */
export function deletePendingPaymentEntry(current: AppData, id: string): AppData | null {
  const removed = current.pendingPayments.find(item => item.id === id);

  if (!removed) return null;

  const linkedIds = current.transactions
    .filter(item => item.paymentId === id)
    .map(item => item.id);

  return {
    ...current,
    pendingPayments: current.pendingPayments.filter(item => item.id !== id),
    transactions: current.transactions.filter(item => item.paymentId !== id),
    deletedTransactionIds: [
      ...new Set([...(current.deletedTransactionIds || []), id, ...linkedIds])
    ]
  };
}
