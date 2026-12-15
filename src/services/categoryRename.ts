import type {
  Budget,
  PendingPayment,
  RecurringEntry,
  Transaction,
  TransactionType
} from "../types";

interface CategoryKey {
  name: string;
  type: TransactionType;
}

interface RenameInput {
  old: CategoryKey;
  next: CategoryKey;
  transactions: Transaction[];
  budgets: Budget[];
  recurringEntries: RecurringEntry[];
  pendingPayments: PendingPayment[];
  now: number;
}

interface RenameResult {
  transactions: Transaction[];
  budgets: Budget[];
  recurringEntries: RecurringEntry[];
  pendingPayments: PendingPayment[];
}

/**
 * Entries store the category by name, so renaming a category has to follow
 * through everywhere the name is stored, or those entries are left pointing at
 * a category that no longer exists. Only entries of the category's own type
 * are touched, so an income and an expense category that share a name never
 * affect each other.
 */
export function renameCategoryEverywhere(input: RenameInput): RenameResult {
  const { old, next, now } = input;
  const nameChanged = old.name !== next.name;
  const typeChanged = old.type !== next.type;

  // A new colour or emoji does not touch any entry.
  if (!nameChanged && !typeChanged) {
    return {
      transactions: input.transactions,
      budgets: input.budgets,
      recurringEntries: input.recurringEntries,
      pendingPayments: input.pendingPayments
    };
  }

  const transactions = input.transactions.map(t =>
    t.category === old.name && t.type === old.type
      ? { ...t, category: next.name, type: next.type, updatedAt: now }
      : t
  );

  // Budgets are expense only, so they follow only an expense rename.
  const budgets =
    old.type === "expense" && nameChanged
      ? input.budgets.map(b =>
          b.category === old.name ? { ...b, category: next.name, updatedAt: now } : b
        )
      : input.budgets;

  const recurringEntries = input.recurringEntries.map(entry =>
    entry.category === old.name && entry.type === old.type
      ? { ...entry, category: next.name, type: next.type, updatedAt: now }
      : entry
  );

  // Pending payments are always income, and their category is an income one.
  const pendingPayments =
    old.type === "income" && next.type === "income" && nameChanged && !typeChanged
      ? input.pendingPayments.map(p =>
          p.category === old.name ? { ...p, category: next.name, updatedAt: now } : p
        )
      : input.pendingPayments;

  return { transactions, budgets, recurringEntries, pendingPayments };
}
