import { memo, useEffect, useRef, type KeyboardEvent } from "react";
import { ChevronDown, MapPin, Tag, User, Wallet } from "lucide-react";
import EventProfit from "./EventProfit";
import MoneyText from "../shared/MoneyText";
import {
  exportEventReceipt,
  exportEventTeamList,
  exportPaymentReceipt
} from "../../services/exports/cashFileExports";
import {
  eventAllocated,
  eventPaid,
  eventPending,
  eventStatus,
  memberOverpaid,
  memberPaid,
  memberPending,
  memberStatus,
  statusLabel
} from "../../services/cash/distributionMath";
import { walletDue } from "../../services/cash/walletPayment";
import { emojiFor } from "../../services/categories/emoji";
import { formatDate, formatTime12, money } from "../../services/money/format";
import type {
  CashDistribution,
  DistributionMember,
  EventCategory,
  PendingPayment,
  Transaction
} from "../../types";

/** Chip tone per payment status. Each chip also has a word and a mark. */
const CX_TONE = {
  paid: "mx-badge--ok",
  partial: "mx-badge--info",
  unpaid: "mx-badge--warn",
  all: ""
} as const;

interface MemberProps {
  event: CashDistribution;
  member: DistributionMember;
  onPay: (member: DistributionMember) => void;
  onDeletePayment: (memberId: string, paymentId: string) => void;
}

/** One team member inside an expanded event: figures, Pay button and payment history. */
function EventMember({ event, member, onPay, onDeletePayment }: MemberProps) {
  const paid = memberPaid(member);
  const pending = memberPending(member);
  const status = memberStatus(member);
  const excess = memberOverpaid(member);

  return (
    <div className="cx-member">
      <div className="cx-member-head">
        <strong className="cx-member-name">{member.memberName}</strong>
        <span className={`cx-mark cx-mark-${status} mx-badge ${CX_TONE[status]}`}>
          {statusLabel(status)}
        </span>
      </div>

      <div className="cx-member-figures">
        <span className="cx-figure">
          <span className="cx-figure-label">Allocated</span>
          <MoneyText text={money(member.allocatedAmount)} />
        </span>
        <span className="cx-figure cx-figure--paid">
          <span className="cx-figure-label">Paid</span>
          <MoneyText text={money(paid)} />
        </span>
        <span className="cx-figure cx-figure--owed">
          <span className="cx-figure-label">Pending</span>
          <MoneyText text={money(pending)} />
        </span>
      </div>

      {excess > 0 && (
        <p className="cx-over">
          Overpaid by <MoneyText text={money(excess)} />
        </p>
      )}

      {pending > 0 && (
        <button
          type="button"
          className="cx-pay"
          aria-label={`Record payment for ${member.memberName}`}
          onClick={() => onPay(member)}
        >
          Pay
        </button>
      )}

      {member.payments?.length ? (
        <ul className="cx-history" aria-label={`Payments for ${member.memberName}`}>
          {member.payments.map(payment => (
            <li className="cx-history-row" key={payment.id}>
              <span className="cx-history-date">{formatDate(payment.paidDate)}</span>
              <MoneyText className="cx-history-amount" text={money(payment.amount)} />
              {payment.referenceNote && (
                <span className="cx-history-note">{payment.referenceNote}</span>
              )}
              <div className="cx-history-actions">
                <button
                  type="button"
                  className="cx-link"
                  aria-label={`Receipt PDF for ${money(payment.amount)} paid on ${formatDate(payment.paidDate)}`}
                  onClick={() => exportPaymentReceipt(event, member, payment)}
                >
                  Receipt PDF
                </button>
                <button
                  type="button"
                  className="cx-link cx-link--danger"
                  aria-label={`Delete payment of ${money(payment.amount)} paid on ${formatDate(payment.paidDate)}`}
                  onClick={() => onDeletePayment(member.id, payment.id)}
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

interface Props {
  event: CashDistribution;
  eventCategories: EventCategory[];
  /** True while this card shows its member list. */
  expanded: boolean;
  /** True while this card's More menu is open. */
  menuOpen: boolean;
  pendingPayments: PendingPayment[];
  onPendingPaymentsChange: (items: PendingPayment[]) => void;
  transactions: Transaction[];
  expenseCategories: string[];
  onAddEventExpense: (expense: Transaction) => void;
  // Handlers take the event (or its id) so the screen can pass one stable
  // function to every card and memo() can skip cards that did not change.
  onToggleDetails: (eventId: string) => void;
  onShowDetails: (eventId: string) => void;
  onPay: (event: CashDistribution, member: DistributionMember) => void;
  onPayAll: (event: CashDistribution) => void;
  onReceive: (
    event: CashDistribution,
    member: DistributionMember,
    paymentId: string,
    left: number
  ) => void;
  onDeletePayment: (eventId: string, memberId: string, paymentId: string) => void;
  onToggleMenu: (eventId: string) => void;
  onCloseMenu: () => void;
  onEdit: (event: CashDistribution) => void;
  onDuplicate: (event: CashDistribution) => void;
  onDelete: (eventId: string) => void;
}

/** One event in Event History. It keeps no state: the screen owns what is open. */
function CashEventCard({
  event,
  eventCategories,
  expanded,
  menuOpen,
  pendingPayments,
  onPendingPaymentsChange,
  transactions,
  expenseCategories,
  onAddEventExpense,
  onToggleDetails,
  onShowDetails,
  onPay,
  onPayAll,
  onReceive,
  onDeletePayment,
  onToggleMenu,
  onCloseMenu,
  onEdit,
  onDuplicate,
  onDelete
}: Props) {
  const allocated = eventAllocated(event);
  const paid = eventPaid(event);
  const pending = eventPending(event);
  const due = walletDue(event, transactions, pendingPayments);
  // Fully paid with my money but not got back yet: the card still reads as pending.
  const waiting = pending <= 0 && due.length > 0;
  const status = waiting ? "unpaid" : eventStatus(event);
  const paidPercent = allocated > 0 ? Math.min((paid / allocated) * 100, 100) : 0;
  const moreRef = useRef<HTMLDivElement>(null);
  const closeMenuRef = useRef(onCloseMenu);

  useEffect(() => {
    closeMenuRef.current = onCloseMenu;
  });

  // An open More menu closes on a tap outside it or on Escape, and the first
  // item takes focus so the arrow keys work straight away.
  useEffect(() => {
    if (!menuOpen) return;

    const root = moreRef.current;
    root?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();

    const onPointerDown = (event: PointerEvent) => {
      if (root && !root.contains(event.target as Node)) closeMenuRef.current();
    };
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      closeMenuRef.current();
      root?.querySelector<HTMLElement>("[aria-haspopup]")?.focus();
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const keys = ["ArrowDown", "ArrowUp", "Home", "End"];
    if (!keys.includes(event.key)) return;

    const items = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]')
    );
    const at = items.indexOf(document.activeElement as HTMLElement);
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? items.length - 1
          : event.key === "ArrowDown"
            ? (at + 1) % items.length
            : (at - 1 + items.length) % items.length;

    event.preventDefault();
    items[next]?.focus();
  }

  return (
    <article
      className={`cx-event mx-card mx-card-press cx-event-${status}`}
      key={event.id}
    >
      <div className="cash-event-top">
        <div>
          <div className="cash-event-title-row">
            <h3>{event.eventName}</h3>
            <span className={`cx-mark cx-mark-${status} mx-badge ${CX_TONE[status]}`}>
              {waiting ? "To receive" : statusLabel(status)}
            </span>
          </div>

          <div className="cash-event-meta">
            <span>{formatDate(event.eventAttendedDate)}</span>
            <span>
              {event.members.length} member{event.members.length === 1 ? "" : "s"}
            </span>
            {event.expectedPaymentDate && pending > 0 && (
              <span className="cx-meta-i">
                <Wallet size={14} strokeWidth={1.5} aria-hidden="true" />
                Expected {formatDate(event.expectedPaymentDate)}
              </span>
            )}
            {event.category && (
              <span className="cx-meta-i">
                {emojiFor(event.category, eventCategories) || (
                  <Tag size={14} strokeWidth={1.5} aria-hidden="true" />
                )}{" "}
                {event.category}
              </span>
            )}
            {event.clientName && (
              <span className="cx-meta-i">
                <User size={14} strokeWidth={1.5} aria-hidden="true" />
                {event.clientName}
              </span>
            )}
            {event.location && (
              <span className="cx-meta-i">
                <MapPin size={14} strokeWidth={1.5} aria-hidden="true" />
                {event.location}
              </span>
            )}
            {event.inTime && <span>In: {formatTime12(event.inTime)}</span>}
            {event.outTime && <span>Out: {formatTime12(event.outTime)}</span>}
          </div>
        </div>

        <button
          className="cash-btn cash-btn-secondary"
          type="button"
          aria-label={`${expanded ? "Hide" : "View"} details for ${event.eventName}`}
          aria-expanded={expanded}
          aria-controls={expanded ? `cash-event-members-${event.id}` : undefined}
          onClick={() => onToggleDetails(event.id)}
        >
          {expanded ? "Hide Details" : "View Details"}
        </button>
      </div>

      <div className="cx-event-sum">
        <div>
          <span>Allocated</span>
          <strong>
            <MoneyText text={money(allocated)} className="mx-money--fit" />
          </strong>
        </div>
        <div>
          <span>Paid</span>
          <strong className="cx-paid">
            <MoneyText text={money(paid)} className="mx-money--fit" />
          </strong>
        </div>
        <div>
          <span>Pending</span>
          <strong className="cx-owed">
            <MoneyText text={money(pending)} className="mx-money--fit" />
          </strong>
        </div>
      </div>

      <div
        className="cx-bar"
        role="progressbar"
        aria-label={`${event.eventName} paid so far`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(paidPercent)}
      >
        <span className="cx-bar-fill mx-grow-x" style={{ width: `${paidPercent}%` }} />
      </div>

      {!expanded && pending > 0 && (
        <div className="cx-owed">
          {event.members
            .filter(member => memberPending(member) > 0)
            .slice(0, 3)
            .map(member => (
              <div className="cx-owed-row" key={member.id}>
                <div className="cx-owed-who">
                  <strong>{member.memberName}</strong>
                  <span>
                    Owed <MoneyText text={money(memberPending(member))} />
                  </span>
                </div>
                <button
                  type="button"
                  className="cx-pay"
                  aria-label={`Record payment for ${member.memberName}`}
                  onClick={() => onPay(event, member)}
                >
                  Pay
                </button>
              </div>
            ))}
          {event.members.filter(member => memberPending(member) > 0).length > 3 && (
            <button
              type="button"
              className="cx-link"
              onClick={() => onShowDetails(event.id)}
            >
              See everyone owed
            </button>
          )}
        </div>
      )}

      {due.length > 0 && (
        <div className="cx-owed">
          {due.map(({ member, payment, left }) => (
            <div className="cx-owed-row" key={payment.id}>
              <div className="cx-owed-who">
                <strong>{member.memberName}</strong>
                <span>
                  Paid by me, to receive <MoneyText text={money(left)} />
                </span>
              </div>
              <button
                type="button"
                className="cx-pay"
                aria-label={`Payment received for ${member.memberName}`}
                onClick={() => onReceive(event, member, payment.id, left)}
              >
                Payment received
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="cash-event-actions">
        {pending > 0 && (
          <button
            className="cash-btn cash-btn-primary"
            type="button"
            aria-label={`Pay all pending for ${event.eventName}`}
            onClick={() => onPayAll(event)}
          >
            Pay All Pending
          </button>
        )}

        <div className="cash-more" ref={moreRef}>
          <button
            className="cash-btn cash-btn-secondary"
            type="button"
            aria-label={`More actions for ${event.eventName}`}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => onToggleMenu(event.id)}
          >
            More <ChevronDown size={16} aria-hidden="true" />
          </button>

          {menuOpen && (
            <div className="cash-more-menu" role="menu" onKeyDown={onMenuKeyDown}>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onCloseMenu();
                  onEdit(event);
                }}
              >
                Edit
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onCloseMenu();
                  onDuplicate(event);
                }}
              >
                Duplicate
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onCloseMenu();
                  exportEventReceipt(event);
                }}
              >
                Event Receipt PDF
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onCloseMenu();
                  exportEventTeamList(event);
                }}
              >
                Team List PDF
              </button>
              <button
                type="button"
                role="menuitem"
                className="cash-more-danger"
                onClick={() => {
                  onCloseMenu();
                  onDelete(event.id);
                }}
              >
                Delete
              </button>
            </div>
          )}
        </div>
      </div>

      {expanded && (
        <div className="cash-event-details" id={`cash-event-members-${event.id}`}>
          {event.notes && (
            <div className="cash-notes">
              <strong>Notes:</strong> {event.notes}
            </div>
          )}

          <EventProfit
            event={event}
            payments={pendingPayments}
            onChange={onPendingPaymentsChange}
            transactions={transactions}
            expenseCategories={expenseCategories}
            onAddExpense={onAddEventExpense}
          />

          <div className="cash-member-list">
            {event.members.map(member => (
              <EventMember
                key={member.id}
                event={event}
                member={member}
                onPay={target => onPay(event, target)}
                onDeletePayment={(memberId, paymentId) =>
                  onDeletePayment(event.id, memberId, paymentId)
                }
              />
            ))}
          </div>
        </div>
      )}
    </article>
  );
}

export default memo(CashEventCard);
