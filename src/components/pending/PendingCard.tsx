import { memo } from "react";
import {
  CheckCircle,
  X,
  Trash2,
  Pencil,
  FileText,
  CalendarDays,
  AlertTriangle,
  MapPin,
  Clock
} from "lucide-react";
import type { Category, PendingPayment } from "../../types";
import { labelWithEmoji } from "../../services/categories/emoji";
import { formatDate, formatTime12 } from "../../services/money/format";
import { exportPendingReceiptPdf } from "../../services/exports/pendingReceipt";
import {
  PENDING_STATUS_LABELS,
  overReceivedAmount,
  pendingStatusKey,
  receivedTotal,
  remainingAmount,
  type PendingStatusKey
} from "../../services/pending/pendingMath";
import {
  DEFAULT_INCOME_CATEGORY,
  dueInfo,
  progressPercent,
  rupees
} from "../../services/pending/pendingView";
import MoneyText from "../shared/MoneyText";

/** Which badge colour each payment status uses. The label always says the status too. */
const STATUS_BADGE: Record<PendingStatusKey, string> = {
  pending: "mx-badge--warn",
  partially_paid: "mx-badge--info",
  overdue: "mx-badge--bad",
  paid: "mx-badge--ok",
  cancelled: ""
};

interface Props {
  payment: PendingPayment;
  /** Today as "YYYY-MM-DD". A new day redraws the card so status and due line update. */
  today: string;
  categories: Category[];
  /** Plays the card entrance and the progress fill (first visit of the session, first cards only). */
  rise: boolean;
  onReceive: (id: string) => void;
  onEdit: (id: string) => void;
  onCancel: (id: string) => void;
  onDelete: (id: string) => void;
}

/**
 * One pending payment. Memoised: it redraws only when its own payment, the
 * categories or its entrance flag change, so typing in search or opening a
 * sheet does not redraw every card. Handlers must be stable (see PendingPayments).
 */
function PendingCard({
  payment,
  today,
  categories,
  rise,
  onReceive,
  onEdit,
  onCancel,
  onDelete
}: Props) {
  const status = pendingStatusKey(payment, today);
  const received = receivedTotal(payment);
  const remaining = remainingAmount(payment);
  const excess = overReceivedAmount(payment);
  const percent = progressPercent(payment.expectedAmount, received);
  const due = dueInfo(payment, status, today);
  const amountTexts = [
    rupees(payment.expectedAmount),
    rupees(received),
    rupees(remaining)
  ];
  const wideAmounts = amountTexts.some(text => text.length > 8);
  const canReceive = status !== "paid" && status !== "cancelled";
  const titleId = `pending-title-${payment.id}`;

  return (
    <article
      aria-labelledby={titleId}
      className={`pending-card pp-card mx-card pp-${status}${rise ? " mx-rise-in" : ""}`}
    >
      <div className="pp-card-top">
        <div className="pp-card-title">
          <h3 id={titleId} className="pp-name" title={payment.customerName}>
            {payment.customerName}
          </h3>
          {due && (
            <p className={`pp-due pp-due-${due.tone}`}>
              <CalendarDays size={14} strokeWidth={1.5} aria-hidden="true" /> {due.text}
            </p>
          )}
          {(payment.eventAttendedDate ||
            payment.clientName ||
            payment.location ||
            payment.inTime ||
            payment.outTime) && (
            <ul className="pp-meta-list">
              {payment.eventAttendedDate && (
                <li>Event {formatDate(payment.eventAttendedDate)}</li>
              )}
              {payment.clientName && <li>Client: {payment.clientName}</li>}
              {payment.location && (
                <li>
                  <MapPin size={14} strokeWidth={1.5} aria-hidden="true" />{" "}
                  {payment.location}
                </li>
              )}
              {(payment.inTime || payment.outTime) && (
                <li>
                  <Clock size={14} strokeWidth={1.5} aria-hidden="true" />{" "}
                  {[
                    payment.inTime ? `In ${formatTime12(payment.inTime)}` : "",
                    payment.outTime ? `Out ${formatTime12(payment.outTime)}` : ""
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </li>
              )}
            </ul>
          )}
        </div>
        <span className={`payment-status mx-badge ${STATUS_BADGE[status]} ${status}`}>
          {status === "paid" && (
            <CheckCircle size={14} strokeWidth={1.5} aria-hidden="true" />
          )}
          {status === "overdue" && (
            <AlertTriangle size={14} strokeWidth={1.5} aria-hidden="true" />
          )}
          {PENDING_STATUS_LABELS[status]}
        </span>
      </div>

      {payment.category && payment.category !== DEFAULT_INCOME_CATEGORY && (
        <p className="pp-category">
          {labelWithEmoji(payment.category, categories, "income")}
        </p>
      )}

      {payment.notes && <p className="pp-notes">{payment.notes}</p>}

      <div className="pp-progress-row">
        <div
          className="pp-progress"
          role="progressbar"
          aria-label={`Amount received from ${payment.customerName}`}
          aria-valuetext={`${percent}% received`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <span
            className={rise ? "mx-grow-x" : undefined}
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>

      <div
        className={`pending-amounts pp-amounts${wideAmounts ? " pp-amounts--wide" : ""}`}
      >
        <div>
          <span>Expected</span>
          <strong>
            <MoneyText text={rupees(payment.expectedAmount)} className="mx-money--fit" />
          </strong>
        </div>
        <div>
          <span>Received</span>
          <strong>
            <MoneyText text={rupees(received)} className="mx-money--fit" />
          </strong>
        </div>
        <div className="pp-amount-left">
          <span>Remaining</span>
          <strong>
            <MoneyText text={rupees(remaining)} className="mx-money--fit" />
          </strong>
        </div>
      </div>

      {excess > 0 && (
        <p className="pp-excess">
          <AlertTriangle size={14} strokeWidth={1.5} aria-hidden="true" />
          <span>
            Received {rupees(excess)} more than expected. If money was recorded twice,
            delete the extra income entry.
          </span>
        </p>
      )}

      {payment.receipts.length > 0 && (
        <details className="payment-history">
          <summary>Payment history ({payment.receipts.length})</summary>
          {payment.receipts.map(receipt => (
            <div className="payment-history-row" key={receipt.id}>
              <p>
                {formatDate(receipt.receivedDate)} · {receipt.method} ·{" "}
                {rupees(receipt.amount)}
              </p>
              <button
                type="button"
                className="receipt-button"
                aria-label={`Print receipt for ${rupees(receipt.amount)} received on ${receipt.receivedDate}`}
                onClick={() => void exportPendingReceiptPdf(payment, receipt)}
              >
                <FileText size={18} strokeWidth={1.5} /> Receipt
              </button>
            </div>
          ))}
        </details>
      )}

      {canReceive && (
        <button
          type="button"
          className="pp-primary mx-btn mx-btn--primary mx-btn--block"
          aria-label={`Record received for ${payment.customerName}`}
          onClick={() => onReceive(payment.id)}
        >
          <CheckCircle size={18} strokeWidth={1.5} /> Record received
        </button>
      )}

      <div className="pp-secondary">
        {status !== "cancelled" && (
          <button
            type="button"
            className="mx-btn mx-btn--secondary mx-btn--sm"
            aria-label={`Edit payment for ${payment.customerName}`}
            onClick={() => onEdit(payment.id)}
          >
            <Pencil size={18} strokeWidth={1.5} /> Edit
          </button>
        )}

        {canReceive && (
          <button
            type="button"
            className="mx-btn mx-btn--secondary mx-btn--sm"
            aria-label={`Cancel payment for ${payment.customerName}`}
            onClick={() => onCancel(payment.id)}
          >
            <X size={18} strokeWidth={1.5} /> Cancel payment
          </button>
        )}

        <button
          type="button"
          className="pp-danger mx-btn mx-btn--danger mx-btn--sm"
          aria-label={`Delete payment for ${payment.customerName}`}
          onClick={() => onDelete(payment.id)}
        >
          <Trash2 size={16} strokeWidth={1.5} /> Delete
        </button>
      </div>
    </article>
  );
}

export default memo(PendingCard);
