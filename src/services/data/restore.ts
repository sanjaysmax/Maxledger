import type { AppData } from "../../types";
import { cleanParents } from "../categories/categoryTree";
import { formatDateTime12 } from "../money/format";
import { decodeLedger } from "./ledgerFormat";
import {
  Collector,
  checkAccount,
  checkBudget,
  checkCategory,
  checkEventCategory,
  checkEventClient,
  checkPreferences,
  checkRecurringEntry,
  checkTeamMember,
  checkTransaction,
  collect,
  finiteNumber,
  isObj,
  makeDistributionChecker,
  makePaymentChecker,
  readDeletedAt
} from "./restoreChecks";
import { checkMyBill } from "./restoreBillChecks";

/**
 * Backup validation.
 *
 * Every record is checked before it can reach the app. Records that cannot be
 * trusted are skipped (and reported) instead of being loaded, so a damaged or
 * wrong file can never put the app into a broken state. Harmless gaps, such as
 * a missing timestamp on an old backup, are repaired.
 */

const MAX_BACKUP_BYTES = 100 * 1024 * 1024;

export interface BackupSummary {
  transactions: number;
  pendingPayments: number;
  categories: number;
  budgets: number;
  accounts: number;
  teamMembers: number;
  eventCategories: number;
  cashDistributions: number;
  /** Missing in summaries made before recurring entries existed. */
  recurringEntries?: number;
}

export interface ValidatedBackup {
  data: AppData;
  summary: BackupSummary;
  /** Plain-language notes about records that were skipped or repaired. */
  issues: string[];
  /** How many records were skipped in total. */
  skipped: number;
  exportedAt?: string;
}

/**
 * Validates the `data` part of a backup (a file or a cloud snapshot).
 * Throws when it holds nothing usable; otherwise returns clean data.
 */
export function validateAppData(raw: unknown): ValidatedBackup {
  if (!isObj(raw)) {
    throw new Error("Backup data is missing or damaged.");
  }

  if (
    !Array.isArray(raw.transactions) ||
    !Array.isArray(raw.pendingPayments) ||
    !Array.isArray(raw.categories) ||
    !Array.isArray(raw.accounts)
  ) {
    throw new Error("Backup data is incomplete: some required lists are missing.");
  }

  const issues = new Collector();

  const transactions = collect("Transaction", raw.transactions, issues, checkTransaction);
  const pendingPayments = collect(
    "Pending payment",
    raw.pendingPayments,
    issues,
    makePaymentChecker(issues)
  );
  const categories = collect("Category", raw.categories, issues, checkCategory);
  const accounts = collect("Account", raw.accounts, issues, checkAccount);
  const budgets = collect("Budget", raw.budgets, issues, checkBudget);
  const teamMembers = collect("Team member", raw.teamMembers, issues, checkTeamMember);
  // Old backups have no category list: leave it undefined so the starter
  // categories are added when the data is loaded.
  const eventCategories =
    raw.eventCategories === undefined
      ? undefined
      : collect("Event category", raw.eventCategories, issues, checkEventCategory);
  const eventClients =
    raw.eventClients === undefined
      ? undefined
      : collect("Event client", raw.eventClients, issues, checkEventClient);
  const cashDistributions = collect(
    "Event",
    raw.cashDistributions,
    issues,
    makeDistributionChecker(issues)
  );

  const myBills =
    raw.myBills === undefined
      ? undefined
      : collect("Bill", raw.myBills, issues, checkMyBill);

  // Old backups have no recurring list: leave it undefined, as it was.
  const recurringEntries =
    raw.recurringEntries === undefined
      ? undefined
      : collect("Recurring entry", raw.recurringEntries, issues, checkRecurringEntry);

  const total =
    raw.transactions.length +
    raw.pendingPayments.length +
    raw.categories.length +
    raw.accounts.length;

  const kept =
    transactions.length + pendingPayments.length + categories.length + accounts.length;

  // A file where every record failed is the wrong file or badly damaged.
  if (total > 0 && kept === 0) {
    throw new Error(
      "None of the records in this backup could be read, so nothing was restored."
    );
  }

  const keptIds = new Set<string>([
    ...transactions.map(item => item.id),
    ...pendingPayments.map(item => item.id),
    ...categories.map(item => item.id),
    ...accounts.map(item => item.id),
    ...budgets.map(item => item.id),
    ...teamMembers.map(item => item.id),
    ...(eventCategories || []).map(item => item.id),
    ...(eventClients || []).map(item => item.id),
    ...cashDistributions.map(item => item.id),
    ...(recurringEntries || []).map(item => item.id)
  ]);

  // A record can never be both present and marked deleted, or the next sync
  // would delete it straight after the restore.
  const deletedTransactionIds = Array.isArray(raw.deletedTransactionIds)
    ? Array.from(
        new Set(
          raw.deletedTransactionIds.filter(
            (id): id is string => typeof id === "string" && !keptIds.has(id)
          )
        )
      )
    : [];

  // Without its date, a delete would be remembered for another full year.
  const deletedAt = readDeletedAt(raw.deletedAt, deletedTransactionIds);

  const data: AppData = {
    transactions,
    pendingPayments,
    categories: cleanParents(categories),
    accounts,
    budgets,
    teamMembers,
    eventCategories,
    eventClients,
    cashDistributions,
    ...(myBills ? { myBills } : {}),
    ...(recurringEntries ? { recurringEntries } : {}),
    deletedTransactionIds,
    ...(deletedAt ? { deletedAt } : {}),
    dashboardPreferences: checkPreferences(raw.dashboardPreferences),
    restoreEpoch: Date.now()
  };

  return {
    data,
    summary: {
      transactions: transactions.length,
      pendingPayments: pendingPayments.length,
      categories: categories.length,
      budgets: budgets.length,
      accounts: accounts.length,
      teamMembers: teamMembers.length,
      eventCategories: (eventCategories || []).length,
      cashDistributions: cashDistributions.length,
      recurringEntries: (recurringEntries || []).length
    },
    issues: issues.finish(),
    skipped: issues.skipped
  };
}

/** Reads and validates a MaxLedger backup file. */
export async function readBackup(file: File): Promise<ValidatedBackup> {
  if (file.size > MAX_BACKUP_BYTES) {
    throw new Error("This file is too large to be a MaxLedger backup.");
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(await file.text());
  } catch {
    throw new Error("This file is not a readable backup (it is not valid JSON).");
  }

  if (!isObj(parsed) || parsed.app !== "MaxLedger") {
    throw new Error("This is not a valid MaxLedger backup.");
  }

  if (finiteNumber(parsed.version) && parsed.version > 2) {
    throw new Error(
      "This backup was made by a newer version of MaxLedger. Update the app and try again."
    );
  }

  // Version 2 files hold paise under `ledger`. Version 1 files hold `data`: rupees,
  // or, in a rescue copy, the stored ledger in paise with its own `dataVersion`.
  let ledger: unknown;

  if (parsed.version === 2) {
    if (!isObj(parsed.ledger)) throw new Error("This is not a valid MaxLedger backup.");
    ledger = decodeLedger(parsed.ledger);
  } else {
    if (!isObj(parsed.data)) throw new Error("This is not a valid MaxLedger backup.");
    ledger = decodeLedger(parsed.data);
  }

  const result = validateAppData(ledger);

  return {
    ...result,
    exportedAt: typeof parsed.exportedAt === "string" ? parsed.exportedAt : undefined
  };
}

function plural(count: number, one: string, many = `${one}s`): string {
  return `${count.toLocaleString("en-IN")} ${count === 1 ? one : many}`;
}

/**
 * Human-readable preview shown before a restore, for example
 * "1,240 transactions, 12 budgets", plus a comparison with current data.
 */
export function describeBackup(backup: ValidatedBackup, current?: AppData): string {
  const { summary } = backup;
  const lines: string[] = [];

  if (backup.exportedAt) {
    const date = new Date(backup.exportedAt);

    if (!Number.isNaN(date.getTime())) {
      lines.push(`Backup from ${formatDateTime12(date)}`);
    }
  }

  lines.push(
    `• ${plural(summary.transactions, "transaction")}`,
    `• ${plural(summary.pendingPayments, "pending payment")}`,
    `• ${plural(summary.categories, "category", "categories")}`,
    `• ${plural(summary.budgets, "budget")}`
  );

  if (summary.cashDistributions || summary.teamMembers) {
    lines.push(
      `• ${plural(summary.cashDistributions, "event")}, ${plural(
        summary.teamMembers,
        "team member"
      )}`
    );
  }

  if (summary.recurringEntries) {
    lines.push(
      `• ${plural(summary.recurringEntries, "recurring entry", "recurring entries")}`
    );
  }

  if (summary.accounts) {
    lines.push(`• ${plural(summary.accounts, "UPI account")}`);
  }

  if (backup.skipped > 0) {
    lines.push(
      "",
      `⚠ ${plural(backup.skipped, "damaged record")} will be skipped:`,
      ...backup.issues.map(issue => `  – ${issue}`)
    );
  }

  if (current) {
    lines.push(
      "",
      `It replaces what you have now: ${plural(
        current.transactions.length,
        "transaction"
      )}, ${plural(current.pendingPayments.length, "pending payment")}.`
    );
  }

  return lines.join("\n");
}
