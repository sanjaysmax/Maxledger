import { memo } from "react";
import { AlertCircle, AlertTriangle, CheckCircle, Pencil, Trash2 } from "lucide-react";
import type { Budget } from "../../types";
import { currency } from "../../services/insights/analyticsFormat";
import { budgetPercent, type BudgetStatus } from "../../services/categories/budgetView";
import { subMoney } from "../../services/money/money";
import MoneyText from "../shared/MoneyText";

const statusText = {
  ok: "On track",
  near: "Near limit",
  over: "Over budget"
} as const;

// Status is a word and a mark (tick, circle, triangle), never colour alone.
const statusBadge = {
  ok: "mx-badge--ok",
  near: "mx-badge--warn",
  over: "mx-badge--bad"
} as const;

interface CardProps {
  item: Budget;
  spent: number;
  status: BudgetStatus;
  parts: { name: string; value: number }[];
  rise: boolean;
  onEdit: (item: Budget) => void;
  onRemove: (id: string) => void;
}

/** One budget. Memoised: it only redraws when its own figures change. */
const BudgetCard = memo(function BudgetCard({
  item,
  spent,
  status,
  parts,
  rise,
  onEdit,
  onRemove
}: CardProps) {
  const percentage = budgetPercent(item.amount, spent);
  const remaining = subMoney(item.amount, spent);

  return (
    <article className={`bm-card mx-card bm-${status}${rise ? " mx-rise-in" : ""}`}>
      <div className="bm-card-top">
        <div className="bm-card-title">
          <h3>{item.category}</h3>
          <span className={`bm-badge mx-badge ${statusBadge[status]} bm-badge-${status}`}>
            {status === "ok" ? (
              <CheckCircle size={14} strokeWidth={1.5} aria-hidden="true" />
            ) : status === "near" ? (
              <AlertCircle size={14} strokeWidth={1.5} aria-hidden="true" />
            ) : (
              <AlertTriangle size={14} strokeWidth={1.5} aria-hidden="true" />
            )}
            {statusText[status]}
          </span>
        </div>

        <div className="bm-card-actions">
          <button
            type="button"
            aria-label={`Edit ${item.category} budget`}
            onClick={() => onEdit(item)}
          >
            <Pencil size={18} strokeWidth={1.5} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="bm-danger"
            onClick={() => onRemove(item.id)}
            aria-label={`Remove ${item.category} budget`}
          >
            <Trash2 size={18} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="bm-card-main">
        <div className="bm-card-figures">
          <div className="bm-card-money">
            <strong>
              <MoneyText text={currency(spent)} className="mx-money--fit" />
            </strong>
            <span>
              of <MoneyText text={currency(item.amount)} />
            </span>
          </div>

          <p className="bm-left">
            {remaining < 0 ? (
              <>
                <MoneyText text={currency(Math.abs(remaining))} /> over budget
              </>
            ) : (
              <>
                <MoneyText text={currency(remaining)} /> remaining
              </>
            )}
          </p>
        </div>

        <span className="bm-pct">{Math.round(percentage)}%</span>
      </div>

      <div
        className={`bm-bar${status === "over" ? " bm-bar-over" : status === "near" ? " bm-bar-near" : ""}`}
        role="progressbar"
        aria-label={`${item.category} budget used`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(Math.min(100, percentage))}
        aria-valuetext={`${Math.round(percentage)} percent used, ${statusText[status]}`}
      >
        <span className="mx-grow-x" style={{ width: `${Math.min(percentage, 100)}%` }} />
      </div>

      {parts.length > 0 && (
        <p className="cm-hint">
          Includes {parts.map(part => `${part.name} ${currency(part.value)}`).join(" · ")}
        </p>
      )}
    </article>
  );
});

export default BudgetCard;
