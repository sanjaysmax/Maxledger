import { useState } from "react";
import { confirmAction } from "../services/confirm";
import { eventPending, memberPending } from "../services/distributionMath";
import { money, today } from "../services/format";
import { round2 } from "../services/money";
import { showToast } from "../services/toast";
import type { CashDistribution, DistributionMember, DistributionPayment } from "../types";
import { useStableCallback } from "./useStableCallback";

/** Which person's payment the Record Payment sheet is for (see CashPaymentSheet). */
interface PaymentTarget {
  key: string;
  eventId: string;
  memberId: string;
  initialAmount: string;
}

const makeId = () => crypto.randomUUID();

/** What the event cards can do: open, duplicate, delete and record payments. */
export function useCashEventActions({
  distributions,
  onDistributionsChange
}: {
  distributions: CashDistribution[];
  onDistributionsChange: (items: CashDistribution[]) => void;
}) {
  const [expandedEventId, setExpandedEventId] = useState<string | null>(null);
  const [moreMenuEventId, setMoreMenuEventId] = useState<string | null>(null);

  // Set while the Record Payment sheet is open. The sheet keeps its own typed text;
  // a new key each time it opens makes it start fresh.
  const [paymentTarget, setPaymentTarget] = useState<PaymentTarget | null>(null);

  function duplicateEvent(event: CashDistribution) {
    const now = Date.now();

    const copy: CashDistribution = {
      ...event,
      id: makeId(),
      eventName: `${event.eventName} (Copy)`,
      createdAt: now,
      updatedAt: now,
      members: event.members.map(member => ({
        ...member,
        id: makeId(),
        payments: []
      }))
    };

    onDistributionsChange([copy, ...distributions]);
    setExpandedEventId(copy.id);
  }

  // No confirm dialog: the app shows an "Undo" toast for a few seconds instead.
  function deleteEvent(id: string) {
    const event = distributions.find(item => item.id === id);
    if (!event) return;

    onDistributionsChange(distributions.filter(item => item.id !== id));

    if (expandedEventId === id) setExpandedEventId(null);
  }

  function openPayment(event: CashDistribution, member: DistributionMember) {
    setPaymentTarget({
      key: makeId(),
      eventId: event.id,
      memberId: member.id,
      initialAmount: String(memberPending(member))
    });
  }

  // No confirm dialog: the app shows an "Undo" toast for a few seconds instead.
  function deletePayment(eventId: string, memberId: string, paymentId: string) {
    onDistributionsChange(
      distributions.map(event =>
        event.id !== eventId
          ? event
          : {
              ...event,
              updatedAt: Date.now(),
              members: event.members.map(member =>
                member.id !== memberId
                  ? member
                  : {
                      ...member,
                      payments: (member.payments || []).filter(
                        payment => payment.id !== paymentId
                      )
                    }
              )
            }
      )
    );
  }

  // Pay All records pending amounts as paid in MaxLedger.
  // It does not transfer money.
  async function payAllPendingMembers(event: CashDistribution) {
    const pendingMembers = event.members.filter(member => memberPending(member) > 0);

    if (pendingMembers.length === 0) {
      showToast("There are no pending payments for this event.");
      return;
    }

    const totalPending = eventPending(event);

    if (
      !(await confirmAction(
        `Record ${money(totalPending)} as paid for all ${pendingMembers.length} pending team members?`,
        { title: "Record all payments", confirmLabel: "Record payments" }
      ))
    )
      return;

    const now = Date.now();

    const updatedEvent: CashDistribution = {
      ...event,
      updatedAt: now,
      members: event.members.map(member => {
        const pending = memberPending(member);
        if (pending <= 0) return member;

        const payment: DistributionPayment = {
          id: makeId(),
          amount: round2(pending),
          paidDate: today(),
          referenceNote: "Recorded using Pay All",
          createdAt: now
        };

        return {
          ...member,
          payments: [...(member.payments || []), payment]
        };
      })
    };

    onDistributionsChange(
      distributions.map(item => (item.id === event.id ? updatedEvent : item))
    );

    showToast(
      `${money(totalPending)} recorded as paid for ${pendingMembers.length} team members.`
    );
  }

  // Stable handlers for the memoised event cards: each always runs the latest
  // version, so typing in the form no longer re-renders every card.
  const stableOpenPayment = useStableCallback(openPayment);
  const stablePayAll = useStableCallback(payAllPendingMembers);
  const stableDeletePayment = useStableCallback(deletePayment);
  const stableDuplicate = useStableCallback(duplicateEvent);
  const stableDelete = useStableCallback(deleteEvent);

  return {
    expandedEventId,
    setExpandedEventId,
    moreMenuEventId,
    setMoreMenuEventId,
    paymentTarget,
    setPaymentTarget,
    stableOpenPayment,
    stablePayAll,
    stableDeletePayment,
    stableDuplicate,
    stableDelete,
    duplicateEvent,
    deleteEvent,
    openPayment,
    deletePayment,
    payAllPendingMembers
  };
}
