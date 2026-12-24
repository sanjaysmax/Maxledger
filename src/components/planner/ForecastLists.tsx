import { memo, useState } from "react";
import { AlertTriangle, Info } from "lucide-react";
import type { ForecastItem, ForecastWarning } from "../../services/planner/forecast";
import { formatDate, moneyFromPaise } from "../../services/money/format";

const KIND_LABEL: Record<ForecastItem["kind"], string> = {
  receipt: "Expected receipt",
  recurring_income: "Recurring income",
  recurring_expense: "Recurring payment"
};

export function WarningRow({ warning }: { warning: ForecastWarning }) {
  const Icon = warning.severity === "info" ? Info : AlertTriangle;

  return (
    <li className={`pl-warning pl-sev-${warning.severity}`}>
      <Icon size={18} aria-hidden="true" />

      <div>
        <strong>{warning.title}</strong>
        <p>{warning.message}</p>
        <small>How this was worked out: {warning.basis}</small>
      </div>
    </li>
  );
}

const LIST_PREVIEW = 12;

export const ItemList = memo(function ItemList({
  items,
  empty
}: {
  items: ForecastItem[];
  empty: string;
}) {
  const [all, setAll] = useState(false);

  if (items.length === 0) return <p className="pl-muted">{empty}</p>;

  const extra = items.length - LIST_PREVIEW;
  const shown = all ? items : items.slice(0, LIST_PREVIEW);

  return (
    <>
      <ul className="pl-list">
        {shown.map(item => (
          <li key={item.id}>
            <div>
              <strong>{item.label}</strong>
              <small>
                {KIND_LABEL[item.kind]} · {formatDate(item.date)}
                {item.dueDate ? ` (was due ${formatDate(item.dueDate)})` : ""}
              </small>
            </div>

            <span className={item.direction === "in" ? "pl-in" : "pl-out"}>
              {item.direction === "in" ? "+" : "-"}
              {moneyFromPaise(item.amountPaise)}
            </span>
          </li>
        ))}
      </ul>

      {extra > 0 && (
        <button
          type="button"
          className="pl-more"
          aria-expanded={all}
          onClick={() => setAll(value => !value)}
        >
          {all ? "Show fewer" : `Show all ${items.length} (${extra} more)`}
        </button>
      )}
    </>
  );
});
