import type {
  AppData,
  Budget,
  Category,
  PendingPayment,
  RecurringEntry,
  Transaction,
  TransactionType
} from "../../types";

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

type Stamped = { updatedAt?: number; createdAt?: number };

/**
 * Gives every changed record the time it already had plus one. That beats the
 * copy that still has the old name, gives the same result on every device, and
 * never beats a real edit made later.
 */
function restamp<T extends Stamped>(before: T[], after: T[]): T[] {
  return after.map((item, index) => {
    const old = before[index];

    return item === old
      ? item
      : { ...item, updatedAt: (old.updatedAt ?? old.createdAt ?? 0) + 1 };
  });
}

/**
 * Run after two copies are merged. A category renamed on one device keeps its
 * id, but entries added on the other device still carry the old name; move them
 * to the name that survived the merge. A name that another category now uses is
 * left alone, because its entries may belong to that category.
 */
export function carryCategoryRenames(
  merged: AppData,
  copies: readonly Category[]
): AppData {
  let data = merged;

  for (const old of copies) {
    const next = merged.categories.find(c => c.id === old.id);

    if (!next || next.type !== old.type || next.name === old.name) continue;

    const nameTaken = merged.categories.some(
      c => c.type === old.type && c.name === old.name
    );

    if (nameTaken) continue;

    const budgets = data.budgets || [];
    const recurringEntries = data.recurringEntries || [];
    const renamed = renameCategoryEverywhere({
      old,
      next,
      transactions: data.transactions,
      budgets,
      recurringEntries,
      pendingPayments: data.pendingPayments,
      now: 0
    });

    data = {
      ...data,
      transactions: restamp(data.transactions, renamed.transactions),
      budgets: restamp(budgets, renamed.budgets),
      recurringEntries:
        data.recurringEntries && restamp(recurringEntries, renamed.recurringEntries),
      pendingPayments: restamp(data.pendingPayments, renamed.pendingPayments)
    };
  }

  return data;
}
