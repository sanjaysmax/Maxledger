import type { CashDistribution, DistributionMember } from "../../types";
import { subMoney, sumMoney } from "../money/money";

export type PaymentFilter = "all" | "paid" | "partial" | "unpaid";

export const memberPaid = (member: DistributionMember): number =>
  sumMoney((member.payments || []).map(payment => payment.amount));

export const memberPending = (member: DistributionMember): number =>
  Math.max(0, subMoney(member.allocatedAmount, memberPaid(member)));

/** Paid beyond the allocation, or 0. Two phones paying the same member can cause it. */
export const memberOverpaid = (member: DistributionMember): number =>
  Math.max(0, subMoney(memberPaid(member), member.allocatedAmount));

export const memberStatus = (member: DistributionMember): PaymentFilter => {
  if (memberPending(member) <= 0) return "paid";
  if (memberPaid(member) > 0) return "partial";
  return "unpaid";
};

export const statusLabel = (status: PaymentFilter): string => {
  if (status === "paid") return "Paid";
  if (status === "partial") return "Partially paid";
  if (status === "unpaid") return "Unpaid";
  return "All";
};

export const eventAllocated = (event: CashDistribution): number =>
  sumMoney(event.members.map(member => member.allocatedAmount));

export const eventPaid = (event: CashDistribution): number =>
  sumMoney(event.members.map(memberPaid));

export const eventPending = (event: CashDistribution): number =>
  sumMoney(event.members.map(memberPending));

export const eventStatus = (event: CashDistribution): PaymentFilter => {
  if (eventPending(event) <= 0) return "paid";
  if (eventPaid(event) > 0) return "partial";
  return "unpaid";
};

/**
 * Sort order for events by when their money is expected.
 * 1. Events with money still pending and an expected date, earliest date first
 *    (overdue and nearest dates are at the top).
 * 2. Events with money pending but no expected date, newest event first.
 * 3. Fully paid events last, newest event first.
 */
export const compareByExpectedDate = (
  a: CashDistribution,
  b: CashDistribution,
  /** Events still to be got back count as pending. */
  waiting?: ReadonlySet<string>
): number => {
  const rank = (event: CashDistribution): number =>
    eventPending(event) <= 0 && !waiting?.has(event.id)
      ? 2
      : event.expectedPaymentDate
        ? 0
        : 1;

  const difference = rank(a) - rank(b);
  if (difference !== 0) return difference;

  if (rank(a) === 0) {
    const byExpected = (a.expectedPaymentDate || "").localeCompare(
      b.expectedPaymentDate || ""
    );
    if (byExpected !== 0) return byExpected;
  }

  return (b.eventAttendedDate || "").localeCompare(a.eventAttendedDate || "");
};
