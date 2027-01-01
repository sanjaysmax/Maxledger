import { carryCategoryRenames } from "../categories/categoryRename";
import { cleanParents } from "../categories/categoryTree";
import type { AppData, Budget, Category, DashboardPreferences } from "../../types";
import { ensureEventCategories } from "../cash/eventCategories";
import { ensureEventClients } from "../cash/eventClients";
import { mergeDeletedAt, pruneDeletedIds } from "./deletedIds";
import {
  MAX_CLOCK_AHEAD_MS,
  mergeCashDistributions,
  mergePendingPayments,
  mergeRecords,
  pickNewer
} from "./recordMerge";

export {
  MAX_CLOCK_AHEAD_MS,
  distributionMemberIds,
  distributionPaymentIds,
  effectiveTime,
  mergeCashDistributions,
  mergePendingPayments,
  mergeRecords,
  withDeletedPayments
} from "./recordMerge";

/**
 * Pure data helpers used when syncing: validate the shape of stored data,
 * add missing default categories, and merge a local copy with the cloud copy.
 * No storage or network code lives here, so all of it can be unit tested.
 */

export const DEFAULT_CATEGORIES: Category[] = [
  {
    id: "income-salary",
    name: "Salary",
    type: "income",
    color: "#34d399",
    icon: "wallet"
  },
  {
    id: "income-freelance",
    name: "Freelance",
    type: "income",
    color: "#60a5fa",
    icon: "laptop"
  },
  {
    id: "income-business",
    name: "Business",
    type: "income",
    color: "#a78bfa",
    icon: "briefcase"
  },
  {
    id: "income-event",
    name: "Event Work",
    type: "income",
    color: "#fbbf24",
    icon: "calendar"
  },
  {
    id: "income-other",
    name: "Other Income",
    type: "income",
    color: "#94a3b8",
    icon: "plus-circle"
  },
  {
    id: "expense-food",
    name: "Food",
    type: "expense",
    color: "#fb923c",
    icon: "utensils"
  },
  {
    id: "expense-transport",
    name: "Transport",
    type: "expense",
    color: "#38bdf8",
    icon: "bike"
  },
  {
    id: "expense-shopping",
    name: "Shopping",
    type: "expense",
    color: "#f472b6",
    icon: "shopping-bag"
  },
  {
    id: "expense-education",
    name: "Education",
    type: "expense",
    color: "#818cf8",
    icon: "book"
  },
  {
    id: "expense-bills",
    name: "Bills",
    type: "expense",
    color: "#facc15",
    icon: "receipt"
  },
  {
    id: "expense-entertainment",
    name: "Entertainment",
    type: "expense",
    color: "#c084fc",
    icon: "gamepad-2"
  },
  {
    id: "expense-health",
    name: "Health",
    type: "expense",
    color: "#4ade80",
    icon: "heart-pulse"
  },
  {
    id: "expense-other",
    name: "Other Expense",
    type: "expense",
    color: "#94a3b8",
    icon: "circle-help"
  }
];

export function isValidData(value: unknown): value is AppData {
  if (!value || typeof value !== "object") return false;

  const data = value as Record<string, unknown>;

  return (
    Array.isArray(data.transactions) &&
    Array.isArray(data.pendingPayments) &&
    Array.isArray(data.categories) &&
    Array.isArray(data.accounts)
  );
}

export function migrateData(data: AppData): AppData {
  const existingIds = new Set(data.categories.map(category => category.id));
  const deletedIds = new Set(data.deletedTransactionIds || []);

  return {
    ...data,
    categories: [
      ...data.categories,
      ...DEFAULT_CATEGORIES.filter(
        category => !existingIds.has(category.id) && !deletedIds.has(category.id)
      )
    ],
    budgets: Array.isArray(data.budgets) ? data.budgets : [],
    teamMembers: Array.isArray(data.teamMembers) ? data.teamMembers : [],
    cashDistributions: Array.isArray(data.cashDistributions)
      ? data.cashDistributions
      : [],
    deletedTransactionIds: Array.isArray(data.deletedTransactionIds)
      ? data.deletedTransactionIds
      : [],
    eventCategories: ensureEventCategories({
      eventCategories: data.eventCategories,
      cashDistributions: Array.isArray(data.cashDistributions)
        ? data.cashDistributions
        : [],
      deletedTransactionIds: Array.isArray(data.deletedTransactionIds)
        ? data.deletedTransactionIds
        : []
    }),
    eventClients: ensureEventClients({
      eventClients: data.eventClients,
      cashDistributions: Array.isArray(data.cashDistributions)
        ? data.cashDistributions
        : [],
      pendingPayments: Array.isArray(data.pendingPayments) ? data.pendingPayments : [],
      deletedTransactionIds: Array.isArray(data.deletedTransactionIds)
        ? data.deletedTransactionIds
        : []
    })
  };
}

/**
 * Two devices can each create a budget for the same category and month. Keeps
 * the newest one, the same one on every device. Budgets without a month are
 * compared only with each other. The older one is left out, not marked as
 * deleted, so it can return if the kept one is removed before an old copy syncs.
 */
function oneBudgetPerMonth(budgets: Budget[], now: number): Budget[] {
  const kept = new Map<string, Budget>();

  for (const budget of budgets) {
    const key = JSON.stringify([budget.category, budget.month || ""]);
    const other = kept.get(key);

    kept.set(key, other ? pickNewer(other, budget, now) : budget);
  }

  const winners = new Set(kept.values());

  return budgets.filter(budget => winners.has(budget));
}

function newerPreferences(
  a?: DashboardPreferences,
  b?: DashboardPreferences
): DashboardPreferences | undefined {
  if (!a) return b;
  if (!b) return a;

  return pickNewer(a, b, Date.now());
}

/** Dates new deleted ids and drops the ones older than a year. */
export function settleDeletedIds(data: AppData, now: number = Date.now()): AppData {
  return pruneDeletedIds(
    data,
    now,
    new Set(DEFAULT_CATEGORIES.map(category => category.id))
  );
}

/**
 * A restore marker as it counts when comparing. A marker more than a day ahead
 * of this clock can only come from a phone whose clock is wrong, so it counts
 * as no marker. Otherwise it would beat every real restore from then on.
 */
function trustedRestoreEpoch(
  epoch: number | undefined,
  now: number = Date.now()
): number {
  return typeof epoch === "number" &&
    Number.isFinite(epoch) &&
    epoch <= now + MAX_CLOCK_AHEAD_MS
    ? epoch
    : 0;
}

/**
 * The copy that a restore marker throws away when two copies are merged, or
 * undefined when the merge keeps both. The caller saves it as a backup first.
 */
export function restoreLoser(
  local: AppData,
  cloud: AppData,
  now: number = Date.now()
): AppData | undefined {
  const localEpoch = trustedRestoreEpoch(local.restoreEpoch, now);
  const cloudEpoch = trustedRestoreEpoch(cloud.restoreEpoch, now);

  if (cloudEpoch > localEpoch) return local;
  if (localEpoch > cloudEpoch) return cloud;

  return undefined;
}

/**
 * The marker for a new restore. It is the phone's time, but never lower than
 * (or equal to) a restore this device already knows about. A phone with a
 * clock that is behind therefore still wins over the older restore it has
 * seen, and a restore stamped by a clock that was far ahead cannot block every
 * later restore: the next one simply goes one above it.
 */
export function nextRestoreEpoch(
  known: Array<number | undefined>,
  now: number = Date.now()
): number {
  let epoch = now;

  for (const value of known) {
    if (trustedRestoreEpoch(value, now) >= epoch) {
      epoch = trustedRestoreEpoch(value, now) + 1;
    }
  }

  return epoch;
}

export function mergeData(
  local: AppData,
  cloud: AppData,
  now: number = Date.now()
): AppData {
  // A restore on one device must win outright; merging would bring
  // deleted items back from the other device.
  const localEpoch = trustedRestoreEpoch(local.restoreEpoch, now);
  const cloudEpoch = trustedRestoreEpoch(cloud.restoreEpoch, now);

  if (cloudEpoch > localEpoch) return migrateData(cloud);
  if (localEpoch > cloudEpoch) return migrateData(local);

  const deletedIds = new Set([
    ...(local.deletedTransactionIds || []),
    ...(cloud.deletedTransactionIds || [])
  ]);

  const transactions = mergeRecords(local.transactions, cloud.transactions).filter(
    transaction => !deletedIds.has(transaction.id)
  );

  const keep = <T extends { id: string }>(items: T[]) =>
    items.filter(item => !deletedIds.has(item.id));

  // A receipt belongs to the income entry created from it. When that entry was
  // deleted on any device, the receipt must go too.
  const removedReceiptIds = new Set<string>();

  for (const transaction of [...local.transactions, ...cloud.transactions]) {
    if (transaction.receiptId && deletedIds.has(transaction.id)) {
      removedReceiptIds.add(transaction.receiptId);
    }
  }

  const merged = migrateData({
    transactions,
    pendingPayments: keep(
      mergePendingPayments(
        local.pendingPayments,
        cloud.pendingPayments,
        removedReceiptIds
      )
    ),
    categories: cleanParents(keep(mergeRecords(local.categories, cloud.categories))),
    accounts: keep(mergeRecords(local.accounts, cloud.accounts)),
    budgets: keep(mergeRecords(local.budgets || [], cloud.budgets || [])),
    teamMembers: keep(mergeRecords(local.teamMembers || [], cloud.teamMembers || [])),
    // Left undefined when neither side has saved a list yet, so the starter
    // categories are added once, by migrateData.
    eventCategories:
      local.eventCategories === undefined && cloud.eventCategories === undefined
        ? undefined
        : keep(mergeRecords(local.eventCategories || [], cloud.eventCategories || [])),
    eventClients:
      local.eventClients === undefined && cloud.eventClients === undefined
        ? undefined
        : keep(mergeRecords(local.eventClients || [], cloud.eventClients || [])),
    cashDistributions: keep(
      mergeCashDistributions(
        local.cashDistributions || [],
        cloud.cashDistributions || [],
        deletedIds
      )
    ),
    // Not filtered by deleted ids: a bill's id is its event's id.
    myBills:
      local.myBills === undefined && cloud.myBills === undefined
        ? undefined
        : mergeRecords(local.myBills || [], cloud.myBills || []),
    // Left undefined when neither side has any, so old data stays unchanged.
    recurringEntries:
      local.recurringEntries === undefined && cloud.recurringEntries === undefined
        ? undefined
        : keep(mergeRecords(local.recurringEntries || [], cloud.recurringEntries || [])),
    deletedTransactionIds: Array.from(deletedIds),
    deletedAt: mergeDeletedAt(local.deletedAt, cloud.deletedAt),
    // Keep the restore marker so it is not wiped by the next ordinary save.
    restoreEpoch: localEpoch || undefined,
    dashboardPreferences: newerPreferences(
      local.dashboardPreferences,
      cloud.dashboardPreferences
    )
  });

  const renamed = carryCategoryRenames(merged, [
    ...local.categories,
    ...cloud.categories
  ]);

  return settleDeletedIds(
    { ...renamed, budgets: oneBudgetPerMonth(renamed.budgets || [], now) },
    now
  );
}

export function mergeWithCloud(local: AppData, cloud: unknown): AppData {
  return isValidData(cloud) ? mergeData(local, cloud) : local;
}
