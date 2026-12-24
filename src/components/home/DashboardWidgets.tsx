import {
  ArrowDownLeft,
  ArrowUpRight,
  CircleDollarSign,
  Clock3,
  Minus,
  Plus,
  TrendingDown,
  TrendingUp,
  Wallet
} from "lucide-react";
import type { Category, PendingPayment, Transaction } from "../../types";
import { labelWithEmoji } from "../../services/categories/emoji";
import { subMoney, sumMoney } from "../../services/money/money";
import { signedMoney } from "../../services/money/signedMoney";
import { dayLabel } from "../../services/home/transactionList";
import CountUp from "../shared/CountUp";
import MoneyText from "../shared/MoneyText";

/*
  The three Home dashboard widgets. They only show what CustomDashboard gives
  them: every figure is worked out there, with the same exact-money helpers as
  before. Moved out of CustomDashboard unchanged apart from the sign fix.
*/

type Money = (amount: number) => string;
type WidgetSize = "compact" | "expanded";

export function BalanceWidget({
  balance,
  monthName,
  monthIncome,
  monthExpenses,
  monthNet,
  spentShare,
  size,
  entering,
  editing,
  money,
  onAddIncome,
  onAddExpense
}: {
  /** The all-time balance, shown as the small chip. */
  balance: number;
  monthName: string;
  monthIncome: number;
  monthExpenses: number;
  monthNet: number;
  spentShare: number;
  size: WidgetSize;
  entering: boolean;
  editing: boolean;
  money: Money;
  onAddIncome?: () => void;
  onAddExpense?: () => void;
}) {
  return (
    <div className="premium-balance-card">
      <div className="premium-balance-top">
        <div className="premium-balance-label">
          <span className="premium-icon-box">
            <Wallet size={18} strokeWidth={1.5} />
          </span>
          <span className="premium-label">{monthName} balance</span>
        </div>
      </div>

      {/* A figure, not a heading: the page outline stays Dashboard > widgets. */}
      <p className={`premium-balance-amount${monthNet < 0 ? " negative" : ""}`}>
        <span className="mx-sr-only">{signedMoney(money, monthNet)}</span>
        <span aria-hidden="true">
          <CountUp value={monthNet} id="home-balance">
            {shown => (
              <MoneyText
                text={signedMoney(money, shown)}
                sizeFrom={signedMoney(money, monthNet)}
                className="mx-money--display"
              />
            )}
          </CountUp>
        </span>
      </p>

      <span className={`double-rule${entering ? " mx-grow-x" : ""}`} aria-hidden="true" />

      <span className={`premium-month-chip ${balance >= 0 ? "up" : "down"}`}>
        {balance >= 0 ? (
          <TrendingUp size={14} strokeWidth={1.5} />
        ) : (
          <TrendingDown size={14} strokeWidth={1.5} />
        )}
        Overall balance {balance < 0 ? "−" : ""}
        {money(Math.abs(balance))}
      </span>

      <div className="premium-balance-stats">
        <div className="premium-stat">
          <div>
            <span className="premium-stat-label">{monthName} income</span>
            <strong>
              <MoneyText text={money(monthIncome)} className="mx-money--fit" />
            </strong>
          </div>
        </div>

        <div className="premium-stat">
          <div>
            <span className="premium-stat-label">{monthName} expenses</span>
            <strong>
              <MoneyText text={money(monthExpenses)} className="mx-money--fit" />
            </strong>
          </div>
        </div>
      </div>

      {size === "expanded" && (
        <div className="premium-month-card">
          <div className="premium-month-head">
            <span>{monthName} so far</span>
            <strong>{spentShare}% spent</strong>
          </div>

          <div
            className="premium-month-bar"
            role="img"
            aria-label={`${spentShare}% of this month's income spent`}
          >
            <span
              className={[
                spentShare >= 90 ? "hot" : spentShare >= 75 ? "warn" : "",
                entering ? "mx-grow-x" : ""
              ]
                .join(" ")
                .trim()}
              style={{ width: `${spentShare}%` }}
            />
          </div>
        </div>
      )}

      {!editing && (onAddIncome || onAddExpense) && (
        <div className="premium-quick-actions">
          {onAddIncome && (
            <button
              type="button"
              className="quick-income"
              aria-label="Add income"
              onClick={onAddIncome}
            >
              <Plus size={18} strokeWidth={1.5} /> Income
            </button>
          )}
          {onAddExpense && (
            <button
              type="button"
              className="quick-expense"
              aria-label="Add expense"
              onClick={onAddExpense}
            >
              <Minus size={18} strokeWidth={1.5} /> Expense
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function RecentWidget({
  recent,
  size,
  categories,
  money
}: {
  /** Newest first, already limited to five. */
  recent: Transaction[];
  size: WidgetSize;
  categories: Category[];
  money: Money;
}) {
  return (
    <div className="premium-widget-content">
      <div className="premium-section-header">
        <div>
          <span className="premium-label">Activity</span>
          <h3>Recent transactions</h3>
        </div>
        <span className="premium-count">{recent.length}</span>
      </div>

      {recent.length === 0 ? (
        <div className="premium-empty-state">
          <CircleDollarSign size={25} strokeWidth={1.5} />
          <p>No transactions yet</p>
          <span>Your activity will appear here.</span>
        </div>
      ) : (
        <div className="premium-transaction-list">
          {recent.slice(0, size === "compact" ? 3 : 5).map(item => (
            <div className="premium-transaction-row" key={item.id}>
              <div className={`premium-transaction-symbol ${item.type}`}>
                {item.type === "income" ? (
                  <ArrowDownLeft size={18} strokeWidth={1.5} />
                ) : (
                  <ArrowUpRight size={18} strokeWidth={1.5} />
                )}
              </div>

              <div className="premium-transaction-details">
                <strong>{item.title}</strong>
                <span>
                  {labelWithEmoji(item.category, categories, item.type)} ·{" "}
                  {dayLabel(item.date)}
                </span>
              </div>

              <div className={`premium-transaction-amount ${item.type}`}>
                <strong>
                  {item.type === "income" ? "+" : "−"}
                  <MoneyText text={money(item.amount)} className="mx-money--row" />
                </strong>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function PendingWidget({
  activePayments,
  outstanding,
  size,
  money
}: {
  activePayments: PendingPayment[];
  outstanding: number;
  size: WidgetSize;
  money: Money;
}) {
  return (
    <div className="premium-widget-content">
      <div className="premium-section-header">
        <div>
          <span className="premium-label">To be collected</span>
          <h3>Pending payments</h3>
        </div>
        <span className="premium-pending-icon">
          <Clock3 size={18} strokeWidth={1.5} />
        </span>
      </div>

      <p className="premium-pending-amount">
        <MoneyText text={money(outstanding)} />
      </p>

      <div className="premium-pending-meta">
        <span className="premium-pending-dot" aria-hidden="true" />
        {activePayments.length} active payment
        {activePayments.length === 1 ? "" : "s"}
      </div>

      {size === "expanded" && (
        <div className="premium-pending-list">
          {activePayments.length === 0 ? (
            <p className="premium-muted">No pending payments.</p>
          ) : (
            activePayments.slice(0, 5).map(payment => {
              const received = sumMoney(payment.receipts.map(receipt => receipt.amount));

              return (
                <div className="premium-pending-row" key={payment.id}>
                  <span>{payment.customerName}</span>
                  <strong>
                    <MoneyText
                      text={money(
                        Math.max(0, subMoney(payment.expectedAmount, received))
                      )}
                      className="mx-money--row"
                    />
                  </strong>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
