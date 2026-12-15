import type { PendingPayment } from "../types";
import { subMoney, sumMoney } from "./money";

export type PendingStatusKey =
  | "pending"
@@ -15,19 +16,16 @@ export const PENDING_STATUS_LABELS: Record<PendingStatusKey, string> = {
  cancelled: "Cancelled"
};

// Rounded to paise so decimal drift (0.1 + 0.2) never leaves a fake balance.
const round2 = (value: number) => Math.round(value * 100) / 100;

export const localToday = (): string =>
  new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);

export const receivedTotal = (payment: PendingPayment): number =>
  round2(payment.receipts.reduce((sum, receipt) => sum + receipt.amount, 0));
  sumMoney(payment.receipts.map(receipt => receipt.amount));

export const remainingAmount = (payment: PendingPayment): number =>
  Math.max(0, round2(payment.expectedAmount - receivedTotal(payment)));
  Math.max(0, subMoney(payment.expectedAmount, receivedTotal(payment)));

export function pendingStatusKey(
  payment: PendingPayment,
@@ -43,8 +41,8 @@ export function pendingStatusKey(

/** Money still to collect: everything that is not paid or cancelled. */
export const outstandingAmount = (payments: PendingPayment[]): number =>
  round2(
  sumMoney(
    payments
      .filter(item => !["paid", "cancelled"].includes(pendingStatusKey(item)))
      .reduce((sum, item) => sum + remainingAmount(item), 0)
      .map(remainingAmount)
  );
