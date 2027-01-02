import type { Transaction } from "../../types";
import { subMoney, sumMoney } from "./money";

export interface Totals {
  income: number;
  expenses: number;
  /** Income minus expenses. Negative when you spent more than you earned. */
  savings: number;
  /** Savings as a percentage of income. 0 when there is no income. */
  savingsRate: number;
}

/** Income, expenses, net and savings rate for a list of transactions. */
export function calculateTotals(
  transactions: Pick<Transaction, "type" | "amount">[]
): Totals {
  const income = sumMoney(
    transactions.filter(item => item.type === "income").map(item => item.amount)
  );

  const expenses = sumMoney(
    transactions.filter(item => item.type === "expense").map(item => item.amount)
  );

  const savings = subMoney(income, expenses);

  return {
    income,
    expenses,
    savings,
    savingsRate: income > 0 ? (savings / income) * 100 : 0
  };
}

/**
 * Leaves out wallet money: paid to a team member from my wallet and got back
 * later. It passes through, so Insights and budgets do not count it as
 * spending or income. Balances and reports still do.
 */
export function withoutWalletMoney<T extends { walletPaymentId?: string }>(
  transactions: readonly T[]
): T[] {
  return transactions.filter(item => !item.walletPaymentId);
}
