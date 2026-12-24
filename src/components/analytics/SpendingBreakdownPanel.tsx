import { Wallet } from "lucide-react";
import EmptyState from "../shared/EmptyState";
import { currency } from "../../services/insights/analyticsFormat";
import { NO_SUB } from "../../services/insights/analyticsBreakdown";

interface Props {
  periodLabel: string;
  categoryData: { name: string; value: number }[];
  /** Expense totals per sub category, keyed by main category name. */
  subData: Record<string, { name: string; value: number }[]>;
  totalExpenses: number;
  expenseColor: (name: string, index: number) => string;
}

/** Expenses by main category with a bar, share and any sub categories. */
export default function SpendingBreakdownPanel({
  periodLabel,
  categoryData,
  subData,
  totalExpenses,
  expenseColor
}: Props) {
  return (
    <section className="analytics-panel" aria-label="Spending breakdown">
      <div className="analytics-heading">
        <h3>Spending breakdown</h3>
        <p>By category · {periodLabel}</p>
      </div>

      {categoryData.length === 0 ? (
        <EmptyState
          compact
          icon={<Wallet size={18} strokeWidth={1.5} />}
          title="No expenses in this period"
          hint="Pick another period or add an expense."
        />
      ) : (
        <>
          <div className="an-cat-list">
            {categoryData.map((item, index) => {
              const share = totalExpenses > 0 ? (item.value / totalExpenses) * 100 : 0;

              return (
                <div
                  className={`an-cat-row${index === 0 ? " an-cat-row-top" : ""}`}
                  key={item.name}
                >
                  <div className="an-cat-line">
                    <span className="an-rank" aria-hidden="true">
                      {index + 1}
                    </span>
                    <span className="an-cat-name">
                      <i
                        className="an-cat-dot"
                        aria-hidden="true"
                        style={{ background: expenseColor(item.name, index) }}
                      />
                      {item.name}
                    </span>
                    <span className="an-cat-share">{share.toFixed(0)}%</span>
                    <strong>{currency(item.value)}</strong>
                  </div>

                  <div className="an-cat-bar">
                    <span
                      className="mx-grow-x an-fill-rank"
                      style={{
                        width: `${share}%`,
                        background: expenseColor(item.name, index)
                      }}
                    />
                  </div>

                  {subData[item.name] && (
                    <ul
                      className="an-sub-list"
                      aria-label={`${item.name} sub categories`}
                    >
                      {subData[item.name].map(sub => (
                        <li key={sub.name}>
                          <span>
                            {sub.name === NO_SUB ? "No sub category" : sub.name}
                          </span>
                          <span>
                            {item.value > 0
                              ? ((sub.value / item.value) * 100).toFixed(0)
                              : 0}
                            %
                          </span>
                          <strong>{currency(sub.value)}</strong>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
