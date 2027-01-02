import { useFields, type SetField } from "./useFields";
import { confirmAction } from "../../services/ui/confirm";
import { eventPending, memberPending } from "../../services/cash/distributionMath";
import { money, today } from "../../services/money/format";
import { round2 } from "../../services/money/money";
import { showToast } from "../../services/ui/toast";
import type {
  CashDistribution,
  DistributionMember,
  DistributionPayment,
  Transaction
} from "../../types";
import { walletTransaction } from "../../services/cash/walletPayment";
import { useStableCallback } from "../shared/useStableCallback";
import { useLatest } from "../shared/useLatest";
import { makeId } from "../../services/data/ids";

/** Which person's payment the Record Payment sheet is for (see CashPaymentSheet). */
interface PaymentTarget {
  key: string;
  eventId: string;
  memberId: string;
  initialAmount: string;
  /** Set when the sheet records money got back for this wallet payment. */
  receivePaymentId?: string;
}

/** Saves wallet transactions, with the new member payments when given. */
export type WalletEntriesHandler = (
  entries: Transaction[],
  distributions?: CashDistribution[]
) => void;

interface OpenState {
  expandedEventId: string | null;
  moreMenuEventId: string | null;
  paymentTarget: PaymentTarget | null;
}

/** What the event list may use. */
export interface CashEventActions {
  open: OpenState;
  set: SetField<OpenState>;
  card: {
    openPayment: (event: CashDistribution, member: DistributionMember) => void;
    payAll: (event: CashDistribution) => Promise<void>;
    openReceive: (
      event: CashDistribution,
      member: DistributionMember,
      paymentId: string,
      left: number
    ) => void;
    deletePayment: (eventId: string, memberId: string, paymentId: string) => void;
    duplicate: (event: CashDistribution) => void;
    remove: (id: string) => void;
  };
}

/** What the event cards can do: open, duplicate, delete and record payments. */
export function useCashEventActions({
  distributions,
  onDistributionsChange,
  onWalletEntries
}: {
  distributions: CashDistribution[];
  onDistributionsChange: (items: CashDistribution[]) => void;
  onWalletEntries: WalletEntriesHandler;
}): CashEventActions {
  // Which card is open, which "more" menu is open, and the payment being recorded.
  // The sheet keeps its own typed text; a new key each time it opens makes it start fresh.
  const [open, set] = useFields(() => ({
    expandedEventId: null as string | null,
    moreMenuEventId: null as string | null,
    paymentTarget: null as PaymentTarget | null
  }));
  const { expandedEventId } = open;
  const latest = useLatest({ distributions, onDistributionsChange, onWalletEntries });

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
    set("expandedEventId", copy.id);
  }

  // No confirm dialog: the app shows an "Undo" toast for a few seconds instead.
  function deleteEvent(id: string) {
    const event = distributions.find(item => item.id === id);
    if (!event) return;

    onDistributionsChange(distributions.filter(item => item.id !== id));

    if (expandedEventId === id) set("expandedEventId", null);
  }

  function openPayment(event: CashDistribution, member: DistributionMember) {
    set("paymentTarget", {
      key: makeId(),
      eventId: event.id,
      memberId: member.id,
      initialAmount: String(memberPending(member))
    });
  }

  function openReceive(
    event: CashDistribution,
    member: DistributionMember,
    paymentId: string,
    left: number
  ) {
    set("paymentTarget", {
      key: makeId(),
      eventId: event.id,
      memberId: member.id,
      initialAmount: String(left),
      receivePaymentId: paymentId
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
  async function payAllPendingMembers(shown: CashDistribution) {
    let event = shown;
    let fromWallet = false;
    let asked = "";

    // Ask, then read the event again. If what is owed changed while the
    // question was open, ask again with the new figures.
    for (;;) {
      const count = event.members.filter(member => memberPending(member) > 0).length;

      if (count === 0) {
        showToast("There are no pending payments for this event.");
        return;
      }

      const question = `Record ${money(eventPending(event))} as paid for all ${count} pending team members?`;

      if (question === asked) break;

      fromWallet = false;
      const confirmed = await confirmAction(
        asked ? `The amounts changed. ${question}` : question,
        {
          title: "Record all payments",
          confirmLabel: "Record payments",
          altLabel: "Payment from my wallet",
          onAlt: () => {
            fromWallet = true;
          }
        }
      );

      if (!confirmed && !fromWallet) return;

      asked = question;
      const current = latest.current.distributions.find(item => item.id === shown.id);

      if (!current) {
        showToast("This event was deleted. Nothing was recorded.");
        return;
      }

      event = current;
    }

    const pendingMembers = event.members.filter(member => memberPending(member) > 0);
    const totalPending = eventPending(event);

    const entries: Transaction[] = [];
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

        if (fromWallet) {
          entries.push(
            walletTransaction({
              type: "expense",
              event,
              memberName: member.memberName,
              paymentId: payment.id,
              amount: payment.amount,
              date: payment.paidDate,
              now,
              id: makeId()
            })
          );
        }

        return {
          ...member,
          payments: [...(member.payments || []), payment]
        };
      })
    };

    const next = latest.current.distributions.map(item =>
      item.id === event.id ? updatedEvent : item
    );

    if (fromWallet) latest.current.onWalletEntries(entries, next);
    else latest.current.onDistributionsChange(next);

    showToast(
      `${money(totalPending)} recorded as paid for ${pendingMembers.length} team members.`
    );
  }

  // Stable handlers for the memoised event cards: each always runs the latest
  // version, so typing in the form no longer re-renders every card.
  const card = {
    openPayment: useStableCallback(openPayment),
    payAll: useStableCallback(payAllPendingMembers),
    openReceive: useStableCallback(openReceive),
    deletePayment: useStableCallback(deletePayment),
    duplicate: useStableCallback(duplicateEvent),
    remove: useStableCallback(deleteEvent)
  };

  return { open, set, card };
}
