import BrandMark from "./components/BrandMark";
import BottomNav from "./components/BottomNav";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ChangeEvent,
  type FocusEvent,
  type KeyboardEvent
} from "react";
import { entryCategories, hasChildren } from "./services/categoryTree";
import { createPortal } from "react-dom";

import {
  Wallet,
  Clock,
  Plus,
  Eye,
  EyeOff,
  LayoutDashboard,
  Tags,
  BarChart3,
  Settings,
  Users,
  Cloud,
  CloudOff,
  RefreshCw,
  AlertTriangle,
  HelpCircle
} from "lucide-react";

import TransactionForm from "./components/TransactionForm";
import TransactionFilters from "./components/TransactionFilters";
import TransactionList from "./components/TransactionList";
import Skeleton from "./components/Skeleton";

import {
  LocalDataUnreadableError,
  hasCloudAccount,
  loadData,
  saveData
} from "./services/storage";
import DataUnreadable from "./components/DataUnreadable";
import { ensureEventCategories } from "./services/eventCategories";
import { ensureEventClients } from "./services/eventClients";
import type {
  AppData,
  Transaction,
  PendingPayment,
  PaymentReceipt,
  TransactionType,
  DashboardPreferences,
  CashDistribution as DistributionRecord,
  RecurringEntry
} from "./types";

import PendingPayments from "./components/PendingPayments";
import CategoryManager from "./components/CategoryManager";
import BudgetManager, { type Budget } from "./components/BudgetManager";
import RecurringEntries from "./components/RecurringEntries";
import {
  confirmOccurrence,
  dueForConfirmation,
  generateAutomatic,
  skipOccurrence
} from "./services/recurringGenerate";
import Analytics from "./components/Analytics";
import SmartInsights from "./components/SmartInsights";
import { ensureExpenseCategory } from "./services/eventReport";
import CustomDashboard from "./components/CustomDashboard";
import SettingsScreen from "./components/SettingsScreen";
import HelpCenter from "./components/HelpCenter";
import { HELP_OPEN_EVENT, tutorialIdFromEvent } from "./services/helpLaunch";
import BackupReminder from "./components/BackupReminder";
import { presetForRange, rangeForPreset, type RangePreset } from "./services/dateRanges";
import CashDistribution from "./components/CashDistribution";
import { settleDeletedIds, withDeletedPayments } from "./services/dataMerge";

import { exportPendingPaymentsCSV, exportTransactionsCSV } from "./services/export";
import { exportBackup } from "./services/backup";
import { readBackup, describeBackup } from "./services/restore";
import { revertDelete, describeRemoval } from "./services/undo";
import { showToast, dismissToast } from "./services/toast";
import { exportPendingPaymentsPdf } from "./services/pendingReport";
import { applyPendingEdit } from "./services/pendingEdit";
import { onReminderTapped, syncPaymentReminders } from "./services/paymentReminders";
import { today } from "./services/format";
import { addMoney, round2 as roundMoney } from "./services/money";
import {
  filterAndSortTransactions,
  groupTransactionsByDay
} from "./services/transactionList";
import {
  deletePendingPaymentEntry,
  deleteTransactionEntry,
  receivePayment
} from "./services/pendingActions";
import { calculateTotals } from "./services/totals";
import {
  exportPendingPaymentsExcel,
  exportBudgetsExcel,
  exportFullDataExcel
} from "./services/excel";
import { confirmAction } from "./services/confirm";
import { useBackClose } from "./hooks/useBackClose";
import { useFlip } from "./hooks/useFlip";
import SuccessCheck from "./components/SuccessCheck";
import { isReducedMotion } from "./services/motionPref";
import { SHEET_OUT_MS } from "./services/motionTimings";
import {
  TRANSACTION_FIELD_ORDER,
  onlyErrors,
  validateAmount,
  validateCategory,
  validateDate,
  validateOptionalDate,
  validateTitle,
  type TransactionFieldErrors,
  type TransactionFieldName
} from "./services/transactionFormRules";
import ErrorBoundary from "./components/ErrorBoundary";

const EMPTY_DATA: AppData = {
  transactions: [],
  pendingPayments: [],
  categories: [],
  accounts: [],
  budgets: [],
  teamMembers: [],
  cashDistributions: []
};

function withDeleted<T extends { id: string }>(
  current: AppData,
  before: T[] | undefined,
  after: T[]
): string[] {
  const kept = new Set(after.map(item => item.id));

  const removed = (before || []).filter(item => !kept.has(item.id)).map(item => item.id);

  return Array.from(new Set([...(current.deletedTransactionIds || []), ...removed]));
}
// The Planner (forecast) is only needed when it is opened.
const Planner = lazy(() => import("./components/Planner"));

type Filter = "all" | "income" | "expense";

type Tab =
  | "home"
  | "pending"
  | "analytics"
  | "distribution"
  | "budgets"
  | "categories"
  | "settings"
  | "help";

const NAV_TABS: { id: Tab; label: string; Icon: typeof Wallet }[] = [
  { id: "home", label: "Home", Icon: LayoutDashboard },
  { id: "pending", label: "Pending", Icon: Clock },
  { id: "analytics", label: "Analytics", Icon: BarChart3 },
  { id: "distribution", label: "Distribution", Icon: Users },
  { id: "budgets", label: "Budgets", Icon: Wallet },
  { id: "categories", label: "Categories", Icon: Tags },
  { id: "settings", label: "Settings", Icon: Settings }
];

// The Home list entrance plays once per app session, not on every tab visit.
let homeListPlayed = false;

// A change is saved on the device at once. The cloud copy is uploaded once
// edits have paused for this long, so a burst of edits is one upload.
const CLOUD_SAVE_QUIET_MS = 1500;

type SyncState = "idle" | "syncing" | "synced" | "local" | "offline" | "error";

const SYNC_LABELS: Record<SyncState, string> = {
  idle: "",
  syncing: "Syncing…",
  synced: "Saved to cloud",
  local: "Saved on device",
  offline: "Offline · saved on device",
  error: "Sync failed · tap to retry"
};

export default function App() {
  const [data, setData] = useState<AppData>(EMPTY_DATA);
  const [loaded, setLoaded] = useState(false);
  const [balanceVisible, setBalanceVisible] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [amountMin, setAmountMin] = useState("");
  const [amountMax, setAmountMax] = useState("");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");
  const [activeTab, setActiveTab] = useState<Tab>("home");
  const [analyticsView, setAnalyticsView] = useState<
    "analytics" | "insights" | "planner"
  >("analytics");
  // Opening Help always remounts it, so it starts fresh at the right place.
  const [helpStart, setHelpStart] = useState<{ id?: string; n: number }>({ n: 0 });
  const openHelp = useCallback((tutorialId?: string) => {
    setHelpStart(current => ({ id: tutorialId, n: current.n + 1 }));
    setActiveTab("help");
  }, []);

  // Lets other screens, such as the welcome screen, open the Help Center.
  useEffect(() => {
    const onOpen = (event: Event) => openHelp(tutorialIdFromEvent(event));

    window.addEventListener(HELP_OPEN_EVENT, onOpen);

    return () => window.removeEventListener(HELP_OPEN_EVENT, onOpen);
  }, [openHelp]);

  // The phone's Back button closes the open form first, then returns to Home,
  // and only then leaves the app.
  useBackClose(activeTab !== "home", () => setActiveTab("home"));

  // Each tab is built fresh, so it starts at the top. Without this, a screen
  // opened from a half-scrolled one lands part-way down or gets clamped. It is
  // instant on purpose: a smooth scroll here would fight the screen fade-in.
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [activeTab]);
  useBackClose(showForm, closeForm);
  const [storageError, setStorageError] = useState("");
  // True when the saved ledger exists but cannot be read. Nothing is saved then.
  const [dataUnreadable, setDataUnreadable] = useState(false);
  const [formType, setFormType] = useState<TransactionType>("income");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [selectedSub, setSelectedSub] = useState("");

  const backupInputRef = useRef<HTMLInputElement>(null);

  // Inline field errors (shown under each field) and the sheet's exit state.
  const [fieldErrors, setFieldErrors] = useState<TransactionFieldErrors>({});
  const [sheetClosing, setSheetClosing] = useState(false);
  const closeTimerRef = useRef<number | undefined>(undefined);
  // True once the person has changed anything in the sheet. A tap on the dim
  // area then does not close it, so half-typed work is not lost by accident.
  const sheetDirtyRef = useRef(false);
  const [syncState, setSyncState] = useState<SyncState>("idle");
  const [retryTick, setRetryTick] = useState(0);
  const syncRunRef = useRef(0);
  const savingRef = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [showFilters, setShowFilters] = useState(false);

  // The latest data, readable from event handlers without waiting for a render.
  const dataRef = useRef<AppData>(data);
  dataRef.current = data;

  // While an "Undo" toast is showing, changes are saved on this device only.
  // A delete that gets undone therefore never reaches the cloud or other
  // devices; once the toast is gone the delete is final and syncs normally.
  const holdCloudRef = useRef(false);
  const undoEntryRef = useRef<object | null>(null);
  // The cloud save waiting for the quiet period to end, if any, and the last
  // retry number seen (a new number means "upload now", not "wait").
  const pendingCloudRef = useRef<(() => void) | null>(null);
  const lastRetryTickRef = useRef(0);

  useEffect(() => {
    let active = true;

    loadData()
      .then(saved => {
        if (active) {
          setData(
            settleDeletedIds({
              ...saved,
              budgets: saved.budgets || [],
              teamMembers: saved.teamMembers || [],
              eventCategories: saved.eventCategories,
              eventClients: saved.eventClients,
              cashDistributions: saved.cashDistributions || []
            })
          );
          setLoaded(true);
        }
      })
      .catch(error => {
        if (!active) return;

        // Keep "loaded" false so no save runs and the stored ledger stays as is.
        if (error instanceof LocalDataUnreadableError) {
          setDataUnreadable(true);
          return;
        }

        setStorageError("Unable to load saved data.");
        setLoaded(true);
      });

    return () => {
      active = false;
    };
  }, []);

  // Saving on the device is immediate. The upload to the cloud waits until
  // edits have paused, then sends the ledger once.
  useEffect(() => {
    if (!loaded) return;

    const run = ++syncRunRef.current;
    const retried = retryTick !== lastRetryTickRef.current;
    lastRetryTickRef.current = retryTick;
    let timer: number | undefined;

    const fail = (error: unknown) => {
      if (run !== syncRunRef.current) return;

      // Offline is expected, not an error. The data is safe on the device
      // and syncs automatically when the connection returns.
      if (!navigator.onLine) {
        setStorageError("");
        setSyncState("offline");
        return;
      }

      setSyncState("error");
      setStorageError(
        error instanceof Error
          ? error.message
          : "Unable to save your data. Your local data may still be available."
      );
    };

    const pushToCloud = () => {
      window.clearTimeout(timer);
      if (pendingCloudRef.current === pushToCloud) pendingCloudRef.current = null;
      if (run !== syncRunRef.current) return;

      // An Undo is showing: the cloud save is sent when it ends.
      if (holdCloudRef.current) {
        setSyncState("local");
        return;
      }

      saveData(data, { skipLocalWrite: true })
        .then(status => {
          if (run !== syncRunRef.current) return;

          setStorageError("");
          setSyncState(status === "synced" ? "synced" : "local");
        })
        .catch(fail);
    };

    setSyncState("syncing");

    saveData(data, { localOnly: true })
      .then(() => {
        if (run !== syncRunRef.current) return;

        setStorageError("");

        if (holdCloudRef.current || !hasCloudAccount()) {
          setSyncState("local");
          return;
        }

        // Upload now after a retry or when the app is not on screen;
        // otherwise wait for a pause in editing.
        pendingCloudRef.current = pushToCloud;
        const wait =
          retried || document.visibilityState === "hidden" ? 0 : CLOUD_SAVE_QUIET_MS;
        timer = window.setTimeout(pushToCloud, wait);
      })
      .catch(fail);

    return () => {
      window.clearTimeout(timer);
      if (pendingCloudRef.current === pushToCloud) pendingCloudRef.current = null;
    };
  }, [data, loaded, retryTick]);

  // Keeps phone reminders in step with the saved payments. A reminder is
  // re-planned whenever payments change, and again when the app comes back to
  // the front, so a new day's "overdue" list is never stale.
  useEffect(() => {
    if (!loaded) return;

    void syncPaymentReminders(data.pendingPayments, data.recurringEntries ?? [], {
      cashDistributions: data.cashDistributions,
      budgets: data.budgets,
      transactions: data.transactions
    });

    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void syncPaymentReminders(
          dataRef.current.pendingPayments,
          dataRef.current.recurringEntries ?? [],
          {
            cashDistributions: dataRef.current.cashDistributions,
            budgets: dataRef.current.budgets,
            transactions: dataRef.current.transactions
          }
        );
      }
    };

    document.addEventListener("visibilitychange", onVisible);

    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [
    data.pendingPayments,
    data.recurringEntries,
    data.cashDistributions,
    data.budgets,
    data.transactions,
    loaded
  ]);

  // Tapping a reminder opens the Pending tab.
  useEffect(() => onReminderTapped(() => setActiveTab("pending")), []);

  // Leaving the app makes a pending delete final, and sends any cloud save
  // that was still waiting, so neither is left unsynced.
  useEffect(() => {
    const onLeave = () => {
      if (undoEntryRef.current) dismissToast();
      pendingCloudRef.current?.();
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") onLeave();
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onLeave);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onLeave);
    };
  }, []);

  useEffect(() => {
    const goOnline = () => setRetryTick(tick => tick + 1);
    const goOffline = () => setSyncState("offline");

    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);

    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  const { income, expenses, savings: balance } = calculateTotals(data.transactions);

  // Sub categories of the chosen category. A sub category an old entry still
  // has, but that was removed from the category, stays selectable so saving
  // the entry never silently drops it.
  const formSubOptions = (() => {
    const names = [
      ...(data.categories.find(c => c.name === selectedCategory && c.type === formType)
        ?.subCategories ?? [])
    ];
    if (selectedSub && !names.includes(selectedSub)) names.push(selectedSub);
    return names;
  })();

  // A main category that has sub categories is a heading: entries use its sub categories.
  const availableCategories = entryCategories(data.categories, formType);

  const visibleTransactions = useMemo(
    () =>
      filterAndSortTransactions(data.transactions, {
        search,
        type: filter,
        category: categoryFilter,
        dateFrom,
        dateTo,
        amountMin,
        amountMax,
        sortOrder
      }),
    [
      data.transactions,
      search,
      filter,
      categoryFilter,
      dateFrom,
      dateTo,
      amountMin,
      amountMax,
      sortOrder
    ]
  );

  const activePreset = presetForRange(dateFrom, dateTo);

  const activeFilterCount =
    (categoryFilter !== "all" ? 1 : 0) +
    (dateFrom !== "" || dateTo !== "" ? 1 : 0) +
    (amountMin !== "" || amountMax !== "" ? 1 : 0) +
    (sortOrder !== "newest" ? 1 : 0);

  const groupedTransactions = useMemo(
    () => groupTransactionsByDay(visibleTransactions),
    [visibleTransactions]
  );

  // Rows that were not in the list a moment ago (a new entry, or a delete that
  // was undone) slide in once. Nothing animates while the data first loads.
  const knownIdsRef = useRef<Set<string> | null>(null);

  const newTransactionIds = useMemo(() => {
    const known = knownIdsRef.current;
    if (!known) return new Set<string>();

    return new Set(
      data.transactions.filter(item => !known.has(item.id)).map(item => item.id)
    );
  }, [data.transactions]);

  useEffect(() => {
    if (!loaded) return;
    knownIdsRef.current = new Set(data.transactions.map(item => item.id));
  }, [loaded, data.transactions]);

  // Home list: rows rise in once (first 6), then slide when the sort or the
  // type filter changes. A saved check shows after a save has committed.
  const listRef = useRef<HTMLElement>(null);
  const snapshotList = useFlip(listRef);
  const [listEntering, setListEntering] = useState(
    () => !homeListPlayed && !isReducedMotion()
  );
  const [saveCheck, setSaveCheck] = useState<number | null>(null);

  useEffect(() => {
    if (!loaded || !listEntering) return;

    homeListPlayed = true;
    const timer = window.setTimeout(() => setListEntering(false), 900);
    return () => window.clearTimeout(timer);
  }, [loaded, listEntering]);

  const hasActiveFilters =
    search.trim() !== "" ||
    filter !== "all" ||
    categoryFilter !== "all" ||
    dateFrom !== "" ||
    dateTo !== "" ||
    amountMin !== "" ||
    amountMax !== "";

  const visibleIncome = visibleTransactions
    .filter(item => item.type === "income")
    .reduce((sum, item) => addMoney(sum, item.amount), 0);

  const visibleExpenses = visibleTransactions
    .filter(item => item.type === "expense")
    .reduce((sum, item) => addMoney(sum, item.amount), 0);

  function clearTransactionFilters() {
    snapshotList();
    setSearch("");
    setFilter("all");
    setCategoryFilter("all");
    setDateFrom("");
    setDateTo("");
    setAmountMin("");
    setAmountMax("");
    setSortOrder("newest");
  }

  function applyDatePreset(preset: RangePreset) {
    const range = rangeForPreset(preset);
    snapshotList();
    setDateFrom(range.from);
    setDateTo(range.to);
  }

  const money = (amount: number) =>
    balanceVisible
      ? `₹${amount.toLocaleString("en-IN", {
          maximumFractionDigits: 2
        })}`
      : "₹••••••";

  function openAddFormOfType(type: TransactionType) {
    const firstCategory = entryCategories(data.categories, type)[0];

    cancelSheetClose();
    sheetDirtyRef.current = false;
    setFieldErrors({});
    setEditingId(null);
    setFormType(type);
    setSelectedCategory(firstCategory?.name || "");
    setSelectedSub("");
    setShowForm(true);
  }

  function openAddForm() {
    openAddFormOfType("income");
  }

  function openEditForm(item: Transaction) {
    cancelSheetClose();
    sheetDirtyRef.current = false;
    setFieldErrors({});
    setEditingId(item.id);
    setFormType(item.type);
    setSelectedCategory(item.category);
    setSelectedSub(item.subCategory || "");
    setShowForm(true);
  }

  function openTransactionFromPlanner(transactionId: string) {
    const item = data.transactions.find(row => row.id === transactionId);

    if (!item) return;

    setActiveTab("home");
    openEditForm(item);
  }

  // A tap on the dim area closes the sheet only if nothing was changed.
  function handleScrimClick() {
    if (sheetDirtyRef.current) {
      formRef.current?.focus({ preventScroll: true });
      return;
    }

    closeForm();
  }

  function cancelSheetClose() {
    if (closeTimerRef.current !== undefined) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = undefined;
    }

    setSheetClosing(false);
  }

  /**
   * Closes the add / edit sheet. Saved data is never held back: by the time
   * this runs the change is already in state. Only the exit animation (160 ms,
   * faster than the 280 ms open) plays before the sheet is removed. With
   * reduced motion it is removed at once.
   */
  function closeForm() {
    if (closeTimerRef.current !== undefined) return;

    sheetDirtyRef.current = false;
    setFieldErrors({});

    const finish = () => {
      closeTimerRef.current = undefined;
      setSheetClosing(false);
      setEditingId(null);
      setShowForm(false);
    };

    if (isReducedMotion()) {
      finish();
      return;
    }

    setSheetClosing(true);
    closeTimerRef.current = window.setTimeout(finish, SHEET_OUT_MS);
  }

  function changeFormType(type: TransactionType) {
    sheetDirtyRef.current = true;
    setFieldErrors(current => ({ ...current, category: undefined }));
    setFormType(type);

    const firstCategory = entryCategories(data.categories, type)[0];

    setSelectedCategory(firstCategory?.name || "");
    setSelectedSub("");
  }

  /** Shows the errors, and moves focus to the first field that has one. */
  function showFieldErrors(errors: TransactionFieldErrors) {
    const found = onlyErrors(errors);

    setFieldErrors(found);

    const first = TRANSACTION_FIELD_ORDER.find(name => found[name]);

    if (first) {
      formRef.current
        ?.querySelector<HTMLElement>(`[name="${first}"]`)
        ?.focus({ preventScroll: false });
    }
  }

  function saveTransaction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (savingRef.current) return;

    const form = new FormData(event.currentTarget);
    const title = String(form.get("title") || "").trim();

    const titleError = validateTitle(title);

    if (titleError) {
      showFieldErrors({ title: titleError });
      return;
    }

    // Rows slide to make room for, or close the gap after, this save.
    snapshotList();

    const now = Date.now();

    // Payment-linked income stays in sync with its pending payment:
    // only the name can change.
    if (editingId && editingTransaction?.paymentId) {
      savingRef.current = true;

      setData(current => ({
        ...current,
        transactions: current.transactions.map(item =>
          item.id === editingId ? { ...item, title, updatedAt: now } : item
        )
      }));

      closeForm();
      setSaveCheck(Date.now());
      window.setTimeout(() => {
        savingRef.current = false;
      }, 600);
      return;
    }

    const category = String(form.get("category") || "").trim();
    const subCategory = String(form.get("subCategory") || "").trim() || undefined;
    const type = form.get("type") === "expense" ? "expense" : "income";
    const rawAmount = Number(form.get("amount"));
    const amount = roundMoney(rawAmount);
    const date = String(form.get("date") || "");

    // A heading-only main category cannot take a new entry. An entry that
    // already has it (saved before it got sub categories) may keep it.
    const chosen = data.categories.find(
      item => item.name === category && item.type === type
    );

    const categoryExists =
      Boolean(chosen && !hasChildren(data.categories, chosen.id)) ||
      category === editingTransaction?.category;

    const optionalDateValue =
      type === "income" ? String(form.get("eventAttendedDate") || "") : "";

    const errors: TransactionFieldErrors = {
      amount: validateAmount(String(form.get("amount") ?? "")),
      category: validateCategory(Boolean(category) && categoryExists),
      date: validateDate(date),
      eventAttendedDate: validateOptionalDate(optionalDateValue)
    };

    if (Object.keys(onlyErrors(errors)).length > 0) {
      showFieldErrors(errors);
      return;
    }

    const eventAttendedDate = optionalDateValue || undefined;

    savingRef.current = true;

    if (editingId) {
      setData(current => ({
        ...current,
        transactions: current.transactions.map(item =>
          item.id === editingId
            ? {
                ...item,
                title,
                category,
                subCategory,
                amount,
                type,
                date,
                eventAttendedDate,
                // The form no longer edits this; keep what an existing
                // entry already has (e.g. set by a pending payment receipt).
                paymentDate: type === "income" ? item.paymentDate : undefined,
                updatedAt: now
              }
            : item
        )
      }));
    } else {
      const transaction: Transaction = {
        id: crypto.randomUUID(),
        title,
        category,
        subCategory,
        amount,
        type,
        date,
        eventAttendedDate,
        createdAt: now,
        updatedAt: now
      };

      setData(current => ({
        ...current,
        transactions: [transaction, ...current.transactions]
      }));
    }

    closeForm();
    setSaveCheck(Date.now());

    window.setTimeout(() => {
      savingRef.current = false;
    }, 600);
  }

  /** The delete is final: stop holding back the cloud save and sync it. */
  function finishUndo(entry: object) {
    if (undoEntryRef.current !== entry) return;

    undoEntryRef.current = null;
    holdCloudRef.current = false;
    setRetryTick(tick => tick + 1);
  }

  function undoDelete(entry: object, before: AppData, after: AppData) {
    if (undoEntryRef.current !== entry) return;

    undoEntryRef.current = null;
    holdCloudRef.current = false;

    snapshotList();
    setData(current => revertDelete(before, after, current));
    showToast("Restored", 1800);
  }

  /** Shows "<label> · Undo" for 5 seconds. */
  function offerUndo(label: string, before: AppData, after: AppData) {
    const entry = {};

    // Showing this toast closes the previous one, which makes that earlier
    // delete final (only the latest delete can be undone).
    showToast(label, {
      duration: 5000,
      actions: [{ label: "Undo", onClick: () => undoDelete(entry, before, after) }],
      // Runs after the Undo button's own handler, so an undo is never
      // mistaken for a timeout.
      onClose: () => {
        window.setTimeout(() => finishUndo(entry), 0);
      }
    });

    undoEntryRef.current = entry;
    holdCloudRef.current = true;
  }

  function applyUndoable(next: AppData, label: string) {
    const before = dataRef.current;

    dataRef.current = next;
    setData(next);
    offerUndo(label, before, next);
  }

  function deleteTransaction(id: string) {
    const result = deleteTransactionEntry(dataRef.current, id, Date.now());

    if (!result) return;

    snapshotList(id);
    applyUndoable(result.data, result.label);
  }

  /**
   * Permanently deletes a pending payment together with the income entries
   * its received payments created. Undo brings all of it back.
   */
  function deletePendingPayment(id: string) {
    const next = deletePendingPaymentEntry(dataRef.current, id);

    if (!next) return;

    applyUndoable(next, "Payment deleted");
  }

  function handleDistributionsChange(items: DistributionRecord[]) {
    const before = dataRef.current;

    const after: AppData = {
      ...before,
      cashDistributions: items,
      deletedTransactionIds: withDeletedPayments(
        withDeleted(before, before.cashDistributions, items),
        before.cashDistributions,
        items
      )
    };

    const removal = describeRemoval(before, after);

    if (removal === "event" || removal === "payment") {
      applyUndoable(
        after,
        removal === "event" ? "Event deleted" : "Payment record deleted"
      );
      return;
    }

    setData(current => ({
      ...current,
      cashDistributions: items,
      deletedTransactionIds: withDeletedPayments(
        withDeleted(current, current.cashDistributions, items),
        current.cashDistributions,
        items
      )
    }));
  }

  async function handleRestore(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      // Every record is checked here; a damaged file stops with a clear message.
      const backup = await readBackup(file);

      const confirmed = await confirmAction(describeBackup(backup, dataRef.current), {
        title: "Restore this backup?",
        confirmLabel: "Restore",
        danger: true
      });

      if (confirmed) {
        // A restore replaces everything, so a pending undo no longer applies.
        dismissToast();

        setData(backup.data);

        setActiveTab("home");
        setSearch("");
        setFilter("all");

        showToast(
          backup.skipped > 0
            ? `Backup restored. ${backup.skipped} damaged record${
                backup.skipped === 1 ? " was" : "s were"
              } skipped.`
            : "Backup restored successfully."
        );
      }
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Unable to restore this backup."
      );
    } finally {
      event.target.value = "";
    }
  }

  function handlePendingChange(payments: PendingPayment[]) {
    setData(current => ({
      ...current,
      pendingPayments: payments
    }));
  }

  function handleCategoriesChange(
    categories: AppData["categories"],
    transactions: Transaction[],
    budgets: Budget[]
  ) {
    setData(current => ({
      ...current,
      categories,
      transactions,
      budgets,
      deletedTransactionIds: withDeleted(current, current.categories, categories)
    }));
  }

  function handleBudgetsChange(budgets: Budget[]) {
    setData(current => ({
      ...current,
      budgets,
      deletedTransactionIds: withDeleted(current, current.budgets, budgets)
    }));
  }

  function handleRecurringChange(recurringEntries: RecurringEntry[]) {
    setData(current => ({
      ...current,
      recurringEntries,
      deletedTransactionIds: withDeleted(
        current,
        current.recurringEntries,
        recurringEntries
      )
    }));
  }

  function handleRecurringConfirm(entryId: string, dueDate: string) {
    const now = Date.now();

    setData(current => confirmOccurrence(current, entryId, dueDate, now));
    showToast("Transaction added", 1800);
  }

  function handleRecurringSkip(entryId: string, dueDate: string) {
    const now = Date.now();

    setData(current => skipOccurrence(current, entryId, dueDate, now));
  }

  function handleDashboardPreferences(preferences: DashboardPreferences) {
    setData(current => ({ ...current, dashboardPreferences: preferences }));
  }

  function handleReceive(paymentId: string, receipt: PaymentReceipt, category?: string) {
    setData(current =>
      receivePayment(current, paymentId, receipt, category, {
        now: Date.now(),
        today: today(),
        newId: () => crypto.randomUUID()
      })
    );
  }

  // The add / edit form is a bottom sheet. While it is open: focus moves into
  // it, the page behind does not scroll, and focus goes back to whatever
  // opened it when it closes.
  useEffect(() => {
    if (!showForm) return;

    const opener = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";

    const amountField =
      formRef.current?.querySelector<HTMLInputElement>('input[name="amount"]');

    if (formRef.current?.dataset.mode === "add" && amountField && !amountField.disabled) {
      amountField.focus({ preventScroll: true });
    } else {
      formRef.current?.focus({ preventScroll: true });
    }

    return () => {
      document.body.style.overflow = previousOverflow;

      if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [showForm]);

  // Never leave an exit timer behind if the app unmounts.
  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== undefined) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  /** Validates one field. Disabled (payment-locked) fields are never checked. */
  function fieldError(name: TransactionFieldName, form: HTMLFormElement): string {
    const element = form.elements.namedItem(name);

    if (
      !(element instanceof HTMLInputElement || element instanceof HTMLSelectElement) ||
      element.disabled
    ) {
      return "";
    }

    switch (name) {
      case "amount":
        return validateAmount(element.value);
      case "title":
        return validateTitle(element.value);
      case "category":
        return validateCategory(
          Boolean(element.value) &&
            (data.categories.some(
              item => item.name === element.value && item.type === formType
            ) ||
              element.value === editingTransaction?.category)
        );
      case "date":
        return validateDate(element.value);
      case "eventAttendedDate":
        return validateOptionalDate(element.value);
    }
  }

  function isFieldName(name: string): name is TransactionFieldName {
    return (TRANSACTION_FIELD_ORDER as string[]).includes(name);
  }

  /** The name of the form control an event came from, or "" for anything else. */
  function fieldNameOf(target: EventTarget): string {
    return target instanceof HTMLInputElement ||
      target instanceof HTMLSelectElement ||
      target instanceof HTMLTextAreaElement
      ? target.name
      : "";
  }

  // Check a field when the person leaves it, not while they are still typing.
  function handleFormBlur(event: FocusEvent<HTMLFormElement>) {
    const name = fieldNameOf(event.target);

    if (!isFieldName(name)) return;

    const message = fieldError(name, event.currentTarget);

    setFieldErrors(current => ({ ...current, [name]: message || undefined }));
  }

  // Once a field shows an error, re-check it as it changes so the message
  // clears the moment the value is fixed.
  function handleFormChange(event: FormEvent<HTMLFormElement>) {
    sheetDirtyRef.current = true;

    const name = fieldNameOf(event.target);

    if (!isFieldName(name) || !fieldErrors[name]) return;

    const message = fieldError(name, event.currentTarget);

    setFieldErrors(current => ({ ...current, [name]: message || undefined }));
  }

  /** The message under a field. The field points to it with aria-describedby. */
  // Escape closes the sheet. Tab stays inside it while it is open.
  function handleSheetKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.stopPropagation();
      closeForm();
      return;
    }

    if (event.key !== "Tab" || !formRef.current) return;

    const focusable = Array.from(
      formRef.current.querySelectorAll<HTMLElement>(
        "button:not(:disabled), input:not(:disabled):not([type=hidden]), select:not(:disabled)"
      )
    );

    if (focusable.length === 0) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;

    if (event.shiftKey && (active === first || active === formRef.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  // Creates the transactions for automatic recurring entries that are due.
  // It runs when the data first loads, when recurring entries change, and when
  // the app comes back to the front (a new day may have started). Running it
  // again never creates a duplicate: each occurrence has a fixed id.
  useEffect(() => {
    if (!loaded) return;

    const run = () => {
      const now = Date.now();
      const { created } = generateAutomatic(dataRef.current, today(), now);

      if (created === 0) return;

      setData(current => generateAutomatic(current, today(), now).data);
      showToast(
        created === 1
          ? "Added 1 recurring transaction"
          : `Added ${created} recurring transactions`,
        4000
      );
    };

    run();

    const onVisible = () => {
      if (document.visibilityState === "visible") run();
    };

    document.addEventListener("visibilitychange", onVisible);

    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [loaded, data.recurringEntries]);

  const editingTransaction = data.transactions.find(item => item.id === editingId);

  const linkedLock = Boolean(editingTransaction?.paymentId);

  // Recurring entries waiting for the person to add or skip them.
  const recurringDueCount = dueForConfirmation(data.recurringEntries, today()).length;

  if (dataUnreadable) return <DataUnreadable />;

  if (!loaded) {
    return (
      <main className="app-shell" aria-busy="true">
        {activeTab === "home" && <div className="mx-hero-skel" aria-hidden="true" />}
        <Skeleton rows={activeTab === "home" ? 4 : 6} label="Loading your ledger" />
      </main>
    );
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <BrandMark className="brand-mark" size={40} />

          <div>
            <h1>MaxLedger</h1>
            <small className="topbar-screen">
              {NAV_TABS.find(tab => tab.id === activeTab)?.label ?? "Help"}
            </small>
          </div>
        </div>

        <div className="topbar-actions">
          {syncState !== "idle" && (
            <button
              type="button"
              className={`sync-pill sync-${syncState}`}
              onClick={() => setRetryTick(tick => tick + 1)}
              disabled={syncState === "syncing" || syncState === "synced"}
              aria-label={SYNC_LABELS[syncState]}
              title={SYNC_LABELS[syncState]}
            >
              {syncState === "synced" && <Cloud />}
              {syncState === "syncing" && <RefreshCw />}
              {(syncState === "offline" || syncState === "local") && <CloudOff />}
              {syncState === "error" && <AlertTriangle />}
              <span>{SYNC_LABELS[syncState]}</span>
            </button>
          )}

          <button
            type="button"
            className="icon-button"
            onClick={() => openHelp()}
            aria-label="Help and tutorials"
            title="Help and tutorials"
          >
            <HelpCircle />
          </button>

          <button
            className="icon-button"
            onClick={() => setBalanceVisible(value => !value)}
            aria-label={balanceVisible ? "Hide balance" : "Show balance"}
            aria-pressed={!balanceVisible}
          >
            {balanceVisible ? <Eye /> : <EyeOff />}
          </button>
        </div>
      </header>

      {storageError && <p role="alert">{storageError}</p>}

      <input
        ref={backupInputRef}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={handleRestore}
      />

      <ErrorBoundary scope="screen" resetKey={activeTab}>
        <div key={activeTab} className="mx-screen">
          {activeTab === "home" && (
            <>
              <BackupReminder data={data} onBackup={() => exportBackup(data)} />

              <CustomDashboard
                balance={balance}
                income={income}
                expenses={expenses}
                transactions={data.transactions}
                pendingPayments={data.pendingPayments}
                categories={data.categories}
                money={money}
                preferences={data.dashboardPreferences}
                onPreferencesChange={handleDashboardPreferences}
                onAddIncome={() => openAddFormOfType("income")}
                onAddExpense={() => openAddFormOfType("expense")}
              />

              <section className="home-section-head">
                <div>
                  <h2>Transactions</h2>
                  <p>
                    {data.transactions.length}{" "}
                    {data.transactions.length === 1 ? "entry" : "entries"}
                  </p>
                </div>

                <button type="button" className="home-add-button" onClick={openAddForm}>
                  <Plus size={18} strokeWidth={1.5} /> Add
                </button>
              </section>

              {showForm &&
                createPortal(
                  <div
                    className="mx-sheet-layer"
                    data-closing={sheetClosing ? "true" : undefined}
                    onKeyDown={handleSheetKeyDown}
                  >
                    <div
                      className="mx-scrim"
                      onClick={handleScrimClick}
                      aria-hidden="true"
                    />

                    <TransactionForm
                      formRef={formRef}
                      formType={formType}
                      isEditing={Boolean(editingId)}
                      editingTransaction={editingTransaction}
                      linkedLock={linkedLock}
                      fieldErrors={fieldErrors}
                      categories={data.categories}
                      availableCategories={availableCategories}
                      subOptions={formSubOptions}
                      selectedCategory={selectedCategory}
                      selectedSub={selectedSub}
                      onCategoryChange={name => {
                        setSelectedCategory(name);
                        setSelectedSub("");
                      }}
                      onSubChange={setSelectedSub}
                      onTypeChange={changeFormType}
                      onSubmit={saveTransaction}
                      onBlur={handleFormBlur}
                      onChange={handleFormChange}
                      onClose={closeForm}
                    />
                  </div>,
                  document.body
                )}

              <TransactionFilters
                search={search}
                onSearchChange={setSearch}
                showFilters={showFilters}
                onToggleFilters={() => setShowFilters(value => !value)}
                activeFilterCount={activeFilterCount}
                hasActiveFilters={hasActiveFilters}
                activePreset={activePreset}
                onPresetChange={applyDatePreset}
                transactions={data.transactions}
                categories={data.categories}
                categoryFilter={categoryFilter}
                onCategoryChange={value => {
                  snapshotList();
                  setCategoryFilter(value);
                }}
                sortOrder={sortOrder}
                onSortChange={value => {
                  snapshotList();
                  setSortOrder(value);
                }}
                dateFrom={dateFrom}
                onDateFromChange={value => {
                  snapshotList();
                  setDateFrom(value);
                }}
                dateTo={dateTo}
                onDateToChange={value => {
                  snapshotList();
                  setDateTo(value);
                }}
                amountMin={amountMin}
                onAmountMinChange={setAmountMin}
                amountMax={amountMax}
                onAmountMaxChange={setAmountMax}
                typeFilter={filter}
                onTypeFilterChange={value => {
                  snapshotList();
                  setFilter(value);
                }}
                onClearFilters={clearTransactionFilters}
              />

              {hasActiveFilters && (
                <p className="filter-summary home-summary" aria-live="polite">
                  <span>
                    <strong>{visibleTransactions.length}</strong>{" "}
                    {visibleTransactions.length === 1 ? "transaction" : "transactions"}
                  </span>
                  <span className="in">+{money(visibleIncome)}</span>
                  <span className="out">−{money(visibleExpenses)}</span>
                </p>
              )}

              <section
                ref={listRef}
                className={`transactions home-transactions${listEntering ? " mx-enter" : ""}`}
              >
                <TransactionList
                  groups={groupedTransactions}
                  hasAnyTransactions={data.transactions.length > 0}
                  hasActiveFilters={hasActiveFilters}
                  categories={data.categories}
                  newTransactionIds={newTransactionIds}
                  onAdd={openAddForm}
                  onClearFilters={clearTransactionFilters}
                  onEdit={openEditForm}
                  onDelete={deleteTransaction}
                />
              </section>
            </>
          )}

          {activeTab === "pending" && (
            <section className="pending-page">
              <section className="welcome">
                <p>Payments</p>
                <h2>Pending payments</h2>
              </section>

              <PendingPayments
                payments={data.pendingPayments}
                categories={data.categories}
                eventClients={ensureEventClients(data)}
                onCreateClient={name =>
                  setData(current => {
                    const now = Date.now();
                    return {
                      ...current,
                      eventClients: [
                        ...ensureEventClients(current),
                        { id: crypto.randomUUID(), name, createdAt: now, updatedAt: now }
                      ]
                    };
                  })
                }
                onChange={handlePendingChange}
                onReceive={handleReceive}
                onEdit={(paymentId, changes) =>
                  setData(current =>
                    applyPendingEdit(current, paymentId, changes, Date.now())
                  )
                }
                onDelete={deletePendingPayment}
                onExportExcel={() =>
                  void exportPendingPaymentsExcel(data.pendingPayments)
                }
                onExportPdf={(items, label) =>
                  void exportPendingPaymentsPdf({ payments: items, label })
                }
                onExportCsv={items => void exportPendingPaymentsCSV(items)}
              />
            </section>
          )}

          {activeTab === "categories" && (
            <section className="pending-page">
              <section className="welcome">
                <p>Settings</p>
                <h2>Categories</h2>
              </section>

              <CategoryManager
                categories={data.categories}
                transactions={data.transactions}
                budgets={data.budgets as Budget[]}
                onChange={handleCategoriesChange}
              />
            </section>
          )}

          {activeTab === "budgets" && (
            <section className="pending-page">
              <section className="welcome">
                <p>Financial planning</p>
                <h2>Budgets</h2>
              </section>

              <BudgetManager
                budgets={data.budgets as Budget[]}
                categories={data.categories}
                transactions={data.transactions}
                onChange={handleBudgetsChange}
                onExportExcel={() =>
                  void exportBudgetsExcel(data.budgets as Budget[], data.transactions)
                }
              />

              <RecurringEntries
                entries={data.recurringEntries ?? []}
                categories={data.categories}
                accounts={data.accounts}
                onChange={handleRecurringChange}
                onConfirm={handleRecurringConfirm}
                onSkip={handleRecurringSkip}
              />
            </section>
          )}

          {activeTab === "analytics" && (
            <>
              <div
                className="filter-tabs pl-switch"
                role="group"
                aria-label="Analytics, insights or planner"
              >
                <button
                  type="button"
                  className={analyticsView === "analytics" ? "filter-active" : ""}
                  aria-pressed={analyticsView === "analytics"}
                  onClick={() => setAnalyticsView("analytics")}
                >
                  Analytics
                </button>

                <button
                  type="button"
                  className={analyticsView === "insights" ? "filter-active" : ""}
                  aria-pressed={analyticsView === "insights"}
                  onClick={() => setAnalyticsView("insights")}
                >
                  Insights
                </button>

                <button
                  type="button"
                  className={analyticsView === "planner" ? "filter-active" : ""}
                  aria-pressed={analyticsView === "planner"}
                  onClick={() => setAnalyticsView("planner")}
                >
                  Planner
                </button>
              </div>

              {analyticsView === "analytics" ? (
                <Analytics
                  categories={data.categories}
                  transactions={data.transactions}
                  pendingPayments={data.pendingPayments}
                  distributions={data.cashDistributions || []}
                  onExportCSV={(rows, clients) =>
                    void exportTransactionsCSV(rows, data.categories, clients)
                  }
                />
              ) : analyticsView === "insights" ? (
                <SmartInsights
                  transactions={data.transactions}
                  pendingPayments={data.pendingPayments}
                  budgets={data.budgets}
                  recurringEntries={data.recurringEntries}
                />
              ) : (
                <Suspense
                  fallback={<Skeleton rows={4} variant="cards" label="Loading planner" />}
                >
                  <Planner
                    transactions={data.transactions}
                    pendingPayments={data.pendingPayments}
                    recurringEntries={data.recurringEntries}
                    cashDistributions={data.cashDistributions}
                    deletedTransactionIds={data.deletedTransactionIds}
                    budgets={data.budgets}
                    onReceive={handleReceive}
                    onOpenTransaction={openTransactionFromPlanner}
                    onOpenSettings={() => setActiveTab("settings")}
                  />
                </Suspense>
              )}
            </>
          )}

          {activeTab === "distribution" && (
            <section className="pending-page">
              <section className="welcome">
                <p>Team payments</p>
                <h2>Cash distribution</h2>
              </section>

              <CashDistribution
                distributions={data.cashDistributions || []}
                teamMembers={data.teamMembers || []}
                eventCategories={ensureEventCategories(data)}
                eventClients={ensureEventClients(data)}
                onClientsChange={(clients, distributions, payments) =>
                  setData(current => ({
                    ...current,
                    eventClients: clients,
                    cashDistributions: distributions,
                    ...(payments ? { pendingPayments: payments } : {}),
                    deletedTransactionIds: withDeleted(
                      current,
                      ensureEventClients(current),
                      clients
                    )
                  }))
                }
                onCategoriesChange={(categories, distributions) =>
                  setData(current => ({
                    ...current,
                    eventCategories: categories,
                    cashDistributions: distributions,
                    deletedTransactionIds: withDeleted(
                      {
                        ...current,
                        deletedTransactionIds: withDeleted(
                          current,
                          ensureEventCategories(current),
                          categories
                        )
                      },
                      current.cashDistributions,
                      distributions
                    )
                  }))
                }
                onDistributionsChange={handleDistributionsChange}
                onTeamMembersChange={items =>
                  setData(current => ({
                    ...current,
                    teamMembers: items,
                    deletedTransactionIds: withDeleted(
                      current,
                      current.teamMembers,
                      items
                    )
                  }))
                }
                pendingPayments={data.pendingPayments}
                onPendingPaymentsChange={handlePendingChange}
                transactions={data.transactions}
                expenseCategories={entryCategories(data.categories, "expense").map(
                  item => item.name
                )}
                onAddEventExpense={expense =>
                  setData(current => ({
                    ...current,
                    categories: ensureExpenseCategory(
                      current.categories,
                      expense.category,
                      Date.now(),
                      crypto.randomUUID()
                    ),
                    transactions: [expense, ...current.transactions]
                  }))
                }
              />
            </section>
          )}

          {activeTab === "settings" && (
            <section className="pending-page">
              <section className="welcome">
                <p>Settings</p>
                <h2>Settings</h2>
              </section>

              <SettingsScreen
                data={data}
                onOpenHelp={() => openHelp()}
                onExportExcel={() => void exportFullDataExcel(data)}
                onBackupFile={() => exportBackup(data)}
                onRestoreFile={() => backupInputRef.current?.click()}
                onRestore={restoredData => {
                  setData({
                    ...restoredData,
                    budgets: restoredData.budgets || [],
                    teamMembers: restoredData.teamMembers || [],
                    eventCategories: restoredData.eventCategories,
                    eventClients: restoredData.eventClients,
                    cashDistributions: restoredData.cashDistributions || [],
                    deletedTransactionIds: restoredData.deletedTransactionIds || []
                  });

                  setSearch("");
                  setFilter("all");
                  setActiveTab("home");
                }}
              />
            </section>
          )}

          {activeTab === "help" && (
            <HelpCenter key={helpStart.n} startTutorialId={helpStart.id} />
          )}
        </div>
      </ErrorBoundary>

      <footer className="app-branding">
        <span>Made by</span>
        <strong>Sanjay S</strong>
      </footer>

      {/* Always in the page, so a screen reader announces the text when it appears. */}
      <div className="mx-sr-only" role="status" aria-live="polite">
        {saveCheck !== null ? "Saved" : ""}
      </div>

      {saveCheck !== null && (
        <SuccessCheck key={saveCheck} onDone={() => setSaveCheck(null)} />
      )}

      <BottomNav
        tabs={NAV_TABS}
        active={activeTab}
        onSelect={setActiveTab}
        budgetBadge={recurringDueCount}
      />
    </main>
  );
}
