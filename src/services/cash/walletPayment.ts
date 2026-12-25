import type {
  CashDistribution,
  DistributionMember,
  DistributionPayment,
  Transaction
} from "../../types";
import { subMoney, sumMoney } from "../money/money";

/**
 * "Payment from my wallet": a team payment made with my own money, to be got
 * back from the client. Nothing extra is stored on the event. The expense and
 * each part received are ordinary transactions carrying the payment's id, so
 * deleting one of them corrects the reminder by itself.
 */
export const WALLET_EXPENSE_CATEGORY = "Team payment";
export const WALLET_INCOME_CATEGORY = "Reimbursement";

export interface WalletDue {
  member: DistributionMember;
  payment: DistributionPayment;
  /** Still to get back. */
  left: number;
}

/** What is still to get back on one payment, or null if it was not paid from my wallet. */
export function walletLeft(
  paymentId: string,
  amount: number,
  transactions: readonly Transaction[]
): number | null {
  const linked = transactions.filter(item => item.walletPaymentId === paymentId);
  if (!linked.some(item => item.type === "expense")) return null;

  const received = linked.filter(item => item.type === "income").map(item => item.amount);
  return Math.max(0, subMoney(amount, sumMoney(received)));
}

export function walletDue(
  event: CashDistribution,
  transactions: readonly Transaction[]
): WalletDue[] {
  return event.members.flatMap(member =>
    (member.payments || []).flatMap(payment => {
      const left = walletLeft(payment.id, payment.amount, transactions);
      return left ? [{ member, payment, left }] : [];
    })
  );
}

export function walletTransaction(input: {
  type: "expense" | "income";
  event: CashDistribution;
  memberName: string;
  paymentId: string;
  amount: number;
  date: string;
  note?: string;
  now: number;
  id: string;
}): Transaction {
  const out = input.type === "expense";

  return {
    id: input.id,
    title: `${out ? "Paid" : "Received"} for ${input.event.eventName} - ${input.memberName}`,
    amount: input.amount,
    category: out ? WALLET_EXPENSE_CATEGORY : WALLET_INCOME_CATEGORY,
    type: input.type,
    date: input.date,
    paymentDate: out ? undefined : input.date,
    notes: input.note?.trim() || undefined,
    walletPaymentId: input.paymentId,
    createdAt: input.now,
    updatedAt: input.now
  };
}
