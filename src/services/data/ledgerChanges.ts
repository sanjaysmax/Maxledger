/**
 * Every change a screen can make to the ledger. Each takes the ledger and
 * returns the new one, and records what it removes so sync keeps it removed.
 * Changes with their own rules live beside them: pendingActions, pendingEdit
 * and recurringGenerate.
 */
import { withDeletedPayments } from "./dataMerge";
import { withDeleted } from "./deletedIds";
import { walletLeft, walletPending, WALLET_INCOME_CATEGORY } from "../cash/walletPayment";
import { ensureEventCategories } from "../cash/eventCategories";
import { ensureEventClients, stableClientId } from "../cash/eventClients";
import type {
  AppData,
  Budget,
  CashDistribution,
  Category,
  DashboardPreferences,
  EventCategory,
  EventClient,
  MyBill,
  PendingPayment,
  RecurringEntry,
  TeamMember,
  Transaction
} from "../../types";

/**
 * Ids of the wallet entries whose payment was deleted from an event that is
 * still there. Deleting a whole event keeps them: that money really moved.
 */
function orphanedWalletEntries(data: AppData, items: CashDistribution[]): Set<string> {
  const events = new Set(items.map(event => event.id));
  const paymentIds = (list: CashDistribution[]) =>
    list.flatMap(event =>
      event.members.flatMap(member => (member.payments || []).map(payment => payment.id))
    );

  const kept = new Set(paymentIds(items));
  const gone = new Set(
    paymentIds(
      (data.cashDistributions || []).filter(event => events.has(event.id))
    ).filter(id => !kept.has(id))
  );

  return new Set(
    data.transactions
      .filter(item => item.walletPaymentId && gone.has(item.walletPaymentId))
      .map(item => item.id)
  );
}

export function changeDistributions(data: AppData, items: CashDistribution[]): AppData {
  const orphaned = orphanedWalletEntries(data, items);
  const transactions = data.transactions.filter(item => !orphaned.has(item.id));
  // Their "to get back" pending entries go too.
  const gonePayments = new Set(
    data.transactions
      .filter(item => orphaned.has(item.id))
      .map(item => item.walletPaymentId)
  );
  const pendingPayments = data.pendingPayments.filter(
    item => !item.walletPaymentId || !gonePayments.has(item.walletPaymentId)
  );

  return {
    ...data,
    cashDistributions: items,
    transactions,
    pendingPayments,
    deletedTransactionIds: withDeletedPayments(
      withDeleted(
        {
          ...data,
          deletedTransactionIds: withDeleted(
            {
              ...data,
              deletedTransactionIds: withDeleted(data, data.transactions, transactions)
            },
            data.pendingPayments,
            pendingPayments
          )
        },
        data.cashDistributions,
        items
      ),
      data.cashDistributions,
      items
    )
  };
}

/**
 * Saves wallet entries, with the new member payments when given, in one change.
 * An income that would take back more than was paid is dropped (double tap).
 */
export function addWalletEntries(
  data: AppData,
  entries: Transaction[],
  distributions: CashDistribution[] | undefined,
  now: number,
  makeCategoryId: () => string
): AppData {
  let next: AppData = distributions
    ? { ...data, cashDistributions: distributions }
    : data;

  for (let entry of entries) {
    if (entry.type === "income") {
      const paymentId = entry.walletPaymentId ?? "";
      const payment = (next.cashDistributions || [])
        .flatMap(event => event.members.flatMap(member => member.payments || []))
        .find(item => item.id === paymentId);
      const left = payment
        ? walletLeft(paymentId, payment.amount, next.transactions)
        : null;

      if (left === null || entry.amount > left) continue;

      // Mark it received on the pending entry too.
      const pending = next.pendingPayments.find(
        item => item.walletPaymentId === paymentId
      );

      if (pending) {
        const receipt = {
          id: entry.id,
          amount: entry.amount,
          receivedDate: entry.date,
          method: "",
          notes: entry.notes
        };

        entry = { ...entry, paymentId: pending.id, receiptId: receipt.id };
        next = {
          ...next,
          pendingPayments: next.pendingPayments.map(item =>
            item.id === pending.id
              ? { ...item, receipts: [...item.receipts, receipt], updatedAt: now }
              : item
          )
        };
      }
    } else {
      const pending = walletPending(next.cashDistributions || [], entry, now);

      if (pending && !next.pendingPayments.some(item => item.id === pending.id)) {
        next = {
          ...next,
          categories: ensureCategory(
            next.categories,
            WALLET_INCOME_CATEGORY,
            "income",
            now,
            makeCategoryId()
          ),
          pendingPayments: [pending, ...next.pendingPayments]
        };
      }
    }

    next = addTransaction(
      {
        ...next,
        categories: ensureCategory(
          next.categories,
          entry.category,
          entry.type,
          now,
          makeCategoryId()
        )
      },
      entry
    );
  }

  return next;
}

/** `payments` is given when a client rename must reach pending payments too. */
export function changeClients(
  data: AppData,
  clients: EventClient[],
  distributions: CashDistribution[],
  payments?: PendingPayment[]
): AppData {
  const before = ensureEventClients(data);
  const kept = new Set(clients.map(item => item.id));
  // The name's own id too, or a name still on an event brings the client back.
  const nameIds = before
    .filter(item => !kept.has(item.id))
    .map(item => stableClientId(item.name));

  return {
    ...data,
    eventClients: clients,
    cashDistributions: distributions,
    ...(payments ? { pendingPayments: payments } : {}),
    deletedTransactionIds: [
      ...new Set([...withDeleted(data, before, clients), ...nameIds])
    ]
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
  return ensureCategory(categories, name, "expense", now, id);
}

function ensureCategory(
  categories: Category[],
  name: string,
  type: Transaction["type"],
  now: number,
  id: string
): Category[] {
  const clean = name.trim();
  const key = clean.toLowerCase();

  if (
    !key ||
    categories.some(item => item.type === type && item.name.trim().toLowerCase() === key)
  ) {
    return categories;
  }

  return [
    ...categories,
    { id, name: clean, type, color: "#10b981", icon: "circle", updatedAt: now }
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

/** Adds or replaces one event's bill. Events, payments and money stay untouched. */
export function saveMyBill(data: AppData, bill: MyBill, now: number): AppData {
  const others = (data.myBills || []).filter(item => item.id !== bill.id);

  return { ...data, myBills: [...others, { ...bill, updatedAt: now }] };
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
