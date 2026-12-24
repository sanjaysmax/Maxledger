import { memo } from "react";
import { CalendarDays, Pause, Pencil, Play, Trash2 } from "lucide-react";
import type { RecurringEntry } from "../../types";
import { formatDate, money } from "../../services/money/format";
import {
  describeFrequency,
  nextDueInfo,
  NEXT_BADGE,
  STATUS_LABEL
} from "../../services/planner/recurringLabels";
import MoneyText from "../shared/MoneyText";

interface RowProps {
  item: RecurringEntry;
  todayText: string;
  rise: boolean;
  onEdit: (item: RecurringEntry) => void;
  onPause: (item: RecurringEntry) => void;
  onResume: (item: RecurringEntry) => void;
  onDelete: (item: RecurringEntry) => Promise<void>;
}

/** One entry. Memoised: it only redraws when its own entry or today changes. */
const RecurringRow = memo(function RecurringRow({
  item,
  todayText,
  rise,
  onEdit,
  onPause,
  onResume,
  onDelete
}: RowProps) {
  const due = nextDueInfo(item.nextDueDate, todayText);

  return (
    <li
      className={`rec-item mx-card rec-item-${item.status}${rise ? " mx-rise-in" : ""}`}
    >
      <div className="rec-item-main">
        <div className="rec-item-text">
          <strong>{item.name}</strong>
          <span>{describeFrequency(item)}</span>
        </div>
        <span className={`rec-amount rec-${item.type}`}>
          {item.type === "income" ? "+" : "-"}
          <MoneyText text={money(item.amount)} className="mx-money--fit" />
        </span>
      </div>

      <div className="rec-badges">
        <span className={`mx-badge rec-status rec-status-${item.status}`}>
          {STATUS_LABEL[item.status]}
        </span>
        {item.status === "active" && (
          <span
            className={`rec-next mx-badge rec-next-${due.tone} ${NEXT_BADGE[due.tone]}`}
          >
            <CalendarDays size={14} strokeWidth={1.5} aria-hidden="true" /> {due.text}
          </span>
        )}
      </div>

      <p className="rec-meta">
        {item.category} · {item.mode === "automatic" ? "Automatic" : "Confirm first"}
        {item.endDate ? ` · Ends ${formatDate(item.endDate)}` : ""}
      </p>

      <div className="rec-actions">
        <button
          type="button"
          aria-label={`Edit ${item.name}`}
          onClick={() => onEdit(item)}
        >
          <Pencil size={18} strokeWidth={1.5} aria-hidden="true" /> Edit
        </button>
        {item.status === "active" && (
          <button
            type="button"
            aria-label={`Pause ${item.name}`}
            onClick={() => onPause(item)}
          >
            <Pause size={18} strokeWidth={1.5} aria-hidden="true" /> Pause
          </button>
        )}
        {item.status === "paused" && (
          <button
            type="button"
            aria-label={`Resume ${item.name}`}
            onClick={() => onResume(item)}
          >
            <Play size={18} strokeWidth={1.5} aria-hidden="true" /> Resume
          </button>
        )}
        <button
          type="button"
          className="rec-danger"
          aria-label={`Delete ${item.name}`}
          onClick={() => void onDelete(item)}
        >
          <Trash2 size={18} strokeWidth={1.5} aria-hidden="true" /> Delete
        </button>
      </div>
    </li>
  );
});

export default RecurringRow;
