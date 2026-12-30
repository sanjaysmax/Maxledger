import type { CashDistribution, DistributionPayment } from "../../types";
import { checkPaymentAmount } from "../money/amountInput";
import { isValidIsoDate } from "../money/validation";
import { memberPending } from "./distributionMath";

/**
 * The rules for the Cash Distribution "Record Payment" sheet. They only decide:
 * the screen keeps its own state, focus, toasts and saving.
 */

function findMember(
  distributions: CashDistribution[],
  eventId: string,
  memberId: string
) {
  return distributions
    .find(item => item.id === eventId)
    ?.members.find(item => item.id === memberId);
}

/**
 * The message to show under the amount field ("" when the amount is fine).
 * When the member cannot be found, only the "is it a valid amount" rule applies.
 */
export function paymentAmountMessage(
  distributions: CashDistribution[],
  eventId: string,
  memberId: string,
  raw: string
): string {
  const member = findMember(distributions, eventId, memberId);

  return checkPaymentAmount(raw, member ? memberPending(member) : null).message;
}

/**
 * The message to show under the date field ("" when the date is fine). The money
 * may have moved on an earlier day, but the date must be real and not in the future.
 * `received` is for money got back from a team member.
 */
export function paymentDateMessage(
  date: string,
  today: string,
  received = false
): string {
  if (isValidIsoDate(date) && date <= today) return "";

  const which = received ? "date you received it" : "payment date";

  return `Choose the ${which}. It cannot be in the future.`;
}

export type PaymentPlan =
  /** The amount is not acceptable: show the message under the field. */
  | { kind: "invalid"; message: string }
  /** The date is not acceptable: show the message under the date. */
  | { kind: "invalid-date"; message: string }
  /** The event or the person is gone: nothing happens. */
  | { kind: "missing" }
  /** The new list, with the payment added to that person only. */
  | { kind: "saved"; distributions: CashDistribution[] };

export function planRecordPayment(input: {
  distributions: CashDistribution[];
  eventId: string;
  memberId: string;
  rawAmount: string;
  paidDate: string;
  today: string;
  note: string;
  now: number;
  id: string;
}): PaymentPlan {
  const { distributions, eventId, memberId } = input;

  const pendingMember = findMember(distributions, eventId, memberId);

  const checked = checkPaymentAmount(
    input.rawAmount,
    pendingMember ? memberPending(pendingMember) : null
  );

  if (checked.amount === null || checked.message) {
    return { kind: "invalid", message: checked.message };
  }

  const dateMessage = paymentDateMessage(input.paidDate, input.today);

  if (dateMessage) return { kind: "invalid-date", message: dateMessage };

  const distribution = distributions.find(item => item.id === eventId);
  const member = distribution?.members.find(item => item.id === memberId);

  if (!distribution || !member) return { kind: "missing" };

  const payment: DistributionPayment = {
    id: input.id,
    amount: checked.amount,
    paidDate: input.paidDate,
    referenceNote: input.note.trim() || undefined,
    createdAt: input.now
  };

  return {
    kind: "saved",
    distributions: distributions.map(item =>
      item.id !== distribution.id
        ? item
        : {
            ...item,
            updatedAt: input.now,
            members: item.members.map(currentMember =>
              currentMember.id === member.id
                ? {
                    ...currentMember,
                    payments: [...(currentMember.payments || []), payment]
                  }
                : currentMember
            )
          }
    )
  };
}
