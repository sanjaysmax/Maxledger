import { memo, useEffect, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Search, Trash2, Wallet } from "lucide-react";
import EmptyState from "../shared/EmptyState";
import { labelWithEmoji } from "../../services/categories/emoji";
import { money as formatMoney } from "../../services/money/format";
import { addMoney, subMoney } from "../../services/money/money";
import {
  TRANSACTION_PAGE_SIZE,
  dayLabel,
  limitDayGroups,
  type TransactionDayGroup
} from "../../services/home/transactionList";
import type { Category, Transaction } from "../../types";

type Props = {
  /** The visible transactions, already filtered, sorted and grouped by day. */
  groups: TransactionDayGroup[];
  /** False when there are no transactions at all (not just none that match). */
  hasAnyTransactions: boolean;
  hasActiveFilters: boolean;
  /** Changes whenever the filters or sort change, so paging starts again. */
  resetKey: string;
  categories: Category[];
  /** Rows that were not in the list a moment ago; they slide in once. */
  newTransactionIds: ReadonlySet<string>;
  onAdd: () => void;
  onClearFilters: () => void;
  onEdit: (item: Transaction) => void;
  onDelete: (id: string) => void;
  /** The screen's formatter, so the hide-balance eye also hides these amounts. */
  money?: (amount: number) => string;
};

type RowProps = {
  item: Transaction;
  /** True for a row that was not in the list a moment ago. */
  isNew: boolean;
  categories: Category[];
  money: (amount: number) => string;
  onEdit: (item: Transaction) => void;
  onDelete: (id: string) => void;
};

/**
 * One transaction row. It only draws again when its own transaction, the
 * categories or the money format change, so typing in the search box does not
 * redraw rows that stay on screen.
 */
const TransactionRow = memo(function TransactionRow({
  item,
  isNew,
  categories,
  money,
  onEdit,
  onDelete
}: RowProps) {
  return (
    <article
      className={`tx-row${isNew ? " mx-rise-in tx-new" : ""}`}
      data-flip-id={item.id}
    >
      <button
        type="button"
        className="tx-main"
        aria-label={`Edit ${item.title}, ${item.type} ${money(item.amount)}, ${item.category}`}
        onClick={() => onEdit(item)}
      >
        <span className={`tx-icon ${item.type}`}>
          {item.type === "income" ? (
            <ArrowDownLeft size={18} strokeWidth={1.5} />
          ) : (
            <ArrowUpRight size={18} strokeWidth={1.5} />
          )}
        </span>

        <span className="tx-body">
          <span className="tx-title">{item.title}</span>
          <span className="tx-meta">
            <span className="tx-cat">
              {labelWithEmoji(item.category, categories, item.type)}
              {item.subCategory ? ` › ${item.subCategory}` : ""}
            </span>
            {item.type === "income" && item.eventAttendedDate && (
              <span>Event {item.eventAttendedDate}</span>
            )}
            {item.type === "income" && item.paymentDate && (
              <span>Paid {item.paymentDate}</span>
            )}
            {item.recurringId && <span>Recurring</span>}
          </span>
        </span>

        <span className={`tx-amount mx-money mx-money--row ${item.type}`}>
          {item.type === "income" ? "+" : "−"}
          {money(item.amount)}
        </span>
      </button>

      <button
        type="button"
        className="tx-delete"
        aria-label={`Delete ${item.title}`}
        onClick={() => onDelete(item.id)}
      >
        <Trash2 size={18} strokeWidth={1.5} />
      </button>
    </article>
  );
});

/**
 * The Home transaction list: day headings with a net amount, one row per
 * transaction, and the two empty states. Moved out of App.tsx unchanged.
 * App keeps the wrapping <section>, because its ref drives the list animation.
 */
export default function TransactionList({
  groups,
  hasAnyTransactions,
  hasActiveFilters,
  resetKey,
  categories,
  newTransactionIds,
  onAdd,
  onClearFilters,
  onEdit,
  onDelete,
  money = formatMoney
}: Props) {
  const [limit, setLimit] = useState(TRANSACTION_PAGE_SIZE);

  // New filters start again from the newest rows.
  useEffect(() => {
    setLimit(TRANSACTION_PAGE_SIZE);
  }, [resetKey]);

  const page = limitDayGroups(groups, limit);

  return (
    <>
      {groups.length === 0 ? (
        !hasAnyTransactions ? (
          <EmptyState
            icon={<Wallet />}
            title="No transactions yet"
            hint="Add your first income or expense to get started."
            actionLabel="Add transaction"
            onAction={onAdd}
          />
        ) : (
          <EmptyState
            icon={<Search />}
            title="No matching transactions"
            hint={
              hasActiveFilters
                ? "Nothing matches these filters. Try clearing some."
                : "Try another search."
            }
            actionLabel={hasActiveFilters ? "Clear filters" : undefined}
            onAction={hasActiveFilters ? onClearFilters : undefined}
          />
        )
      ) : (
        page.groups.map(group => {
          const dayNet = group.items.reduce(
            (sum, item) =>
              item.type === "income"
                ? addMoney(sum, item.amount)
                : subMoney(sum, item.amount),
            0
          );

          return (
            <div className="tx-day-group" key={group.date}>
              <h3 className="tx-day">
                {dayLabel(group.date)}
                <span>{group.items.length}</span>
                <em className={`tx-day-net ${dayNet >= 0 ? "in" : "out"}`}>
                  {dayNet >= 0 ? "+" : "−"}
                  {money(Math.abs(dayNet))}
                </em>
              </h3>

              <div className="tx-card">
                {group.items.map(item => (
                  <TransactionRow
                    key={item.id}
                    item={item}
                    isNew={newTransactionIds.has(item.id)}
                    categories={categories}
                    money={money}
                    onEdit={onEdit}
                    onDelete={onDelete}
                  />
                ))}
              </div>
            </div>
          );
        })
      )}

      {page.shown < page.total && (
        <button
          type="button"
          className="tx-more"
          onClick={() => setLimit(current => current + TRANSACTION_PAGE_SIZE)}
        >
          Show {Math.min(TRANSACTION_PAGE_SIZE, page.total - page.shown)} more (
          {page.total - page.shown} not shown)
        </button>
      )}
    </>
  );
}
