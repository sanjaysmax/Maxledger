/**
 * Every change a screen can make to the ledger. Each takes the ledger and
 * returns the new one, and records what it removes so sync keeps it removed.
 * Changes with their own rules live beside them: pendingActions, pendingEdit
 * and recurringGenerate.
 */
import { withDeletedPayments } from "./dataMerge";
import { withDeleted } from "./deletedIds";
import { ensureEventCategories } from "../cash/eventCategories";
import { ensureEventClients } from "../cash/eventClients";
import type {
  AppData,
  Budget,
  CashDistribution,
  Category,
  DashboardPreferences,
  EventCategory,
  EventClient,
  PendingPayment,
  RecurringEntry,
  TeamMember,
  Transaction
} from "../../types";

export function changeDistributions(data: AppData, items: CashDistribution[]): AppData {
  return {
    ...data,
    cashDistributions: items,
    deletedTransactionIds: withDeletedPayments(
      withDeleted(data, data.cashDistributions, items),
      data.cashDistributions,
      items
    )
  };
}

/** `payments` is given when a client rename must reach pending payments too. */
export function changeClients(
  data: AppData,
  clients: EventClient[],
  distributions: CashDistribution[],
  payments?: PendingPayment[]
): AppData {
  return {
    ...data,
    eventClients: clients,
    cashDistributions: distributions,
    ...(payments ? { pendingPayments: payments } : {}),
    deletedTransactionIds: withDeleted(data, ensureEventClients(data), clients)
  };
}

export function changeEventCategories(
  data: AppData,
  categories: EventCategory[],
  distributions: CashDistribution[]
): AppData {
  const deletedTransactionIds = withDeleted(
    data,
    ensureEventCategories(data),
    categories
  );

  return {
    ...data,
    eventCategories: categories,
    cashDistributions: distributions,
    deletedTransactionIds: withDeleted(
      { ...data, deletedTransactionIds },
      data.cashDistributions,
      distributions
    )
  };
}

export function changeTeamMembers(data: AppData, items: TeamMember[]): AppData {
  return {
    ...data,
    teamMembers: items,
    deletedTransactionIds: withDeleted(data, data.teamMembers, items)
  };
}

export function addClient(data: AppData, name: string, now: number, id: string): AppData {
  return {
    ...data,
    eventClients: [
      ...ensureEventClients(data),
      { id, name, createdAt: now, updatedAt: now }
    ]
  };
}

export function addTransaction(data: AppData, transaction: Transaction): AppData {
  return { ...data, transactions: [transaction, ...data.transactions] };
}

/**
 * The expense categories with `name` included. If one with that name already
 * exists (ignoring capitals) the same array comes back, so nothing is duplicated.
 */
export function ensureExpenseCategory(
  categories: Category[],
  name: string,
  now: number,
  id: string
): Category[] {
  const clean = name.trim();
  const key = clean.toLowerCase();

  if (
    !key ||
    categories.some(
      item => item.type === "expense" && item.name.trim().toLowerCase() === key
    )
  ) {
    return categories;
  }

  return [
    ...categories,
    { id, name: clean, type: "expense", color: "#10b981", icon: "circle", updatedAt: now }
  ];
}

/** An expense recorded from an event. Its category is created if it is new. */
export function addEventExpense(
  data: AppData,
  expense: Transaction,
  now: number,
  categoryId: string
): AppData {
  return addTransaction(
    {
      ...data,
      categories: ensureExpenseCategory(
        data.categories,
        expense.category,
        now,
        categoryId
      )
    },
    expense
  );
}

/** For income linked to a pending payment: only the name can change. */
export function renameTransaction(
  data: AppData,
  id: string,
  title: string,
  now: number
): AppData {
  return {
    ...data,
    transactions: data.transactions.map(item =>
      item.id === id ? { ...item, title, updatedAt: now } : item
    )
  };
}

/** What the add / edit sheet can change on an existing entry. */
export type TransactionEdit = Pick<
  Transaction,
  "title" | "category" | "subCategory" | "amount" | "type" | "date" | "eventAttendedDate"
>;

export function editTransaction(
  data: AppData,
  id: string,
  edit: TransactionEdit,
  now: number
): AppData {
  return {
    ...data,
    transactions: data.transactions.map(item =>
      item.id === id
        ? {
            ...item,
            ...edit,
            // The form no longer edits this; keep what an existing
            // entry already has (e.g. set by a pending payment receipt).
            paymentDate: edit.type === "income" ? item.paymentDate : undefined,
            updatedAt: now
          }
        : item
    )
  };
}

export function changePendingPayments(
  data: AppData,
  pendingPayments: PendingPayment[]
): AppData {
  return { ...data, pendingPayments };
}

/** A category change also carries the records it renamed. */
export function changeCategories(
  data: AppData,
  categories: AppData["categories"],
  transactions: Transaction[],
  budgets: Budget[],
  recurringEntries: RecurringEntry[],
  pendingPayments: PendingPayment[]
): AppData {
  return {
    ...data,
    categories,
    transactions,
    budgets,
    recurringEntries,
    pendingPayments,
    deletedTransactionIds: withDeleted(data, data.categories, categories)
  };
}

export function changeBudgets(data: AppData, budgets: Budget[]): AppData {
  return {
    ...data,
    budgets,
    deletedTransactionIds: withDeleted(data, data.budgets, budgets)
  };
}

export function changeRecurringEntries(
  data: AppData,
  recurringEntries: RecurringEntry[]
): AppData {
  return {
    ...data,
    recurringEntries,
    deletedTransactionIds: withDeleted(data, data.recurringEntries, recurringEntries)
  };
}

export function changeDashboardPreferences(
  data: AppData,
  dashboardPreferences: DashboardPreferences
): AppData {
  return { ...data, dashboardPreferences };
}

/** Lists that an older saved or restored copy may not have. */
export function withListDefaults(data: AppData): AppData {
  return {
    ...data,
    budgets: data.budgets || [],
    teamMembers: data.teamMembers || [],
    // Named only to hold their place, so the saved file keeps the same key order.
    eventCategories: data.eventCategories,
    eventClients: data.eventClients,
    cashDistributions: data.cashDistributions || [],
    deletedTransactionIds: data.deletedTransactionIds || []
  };
}
