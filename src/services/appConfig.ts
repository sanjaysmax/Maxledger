import {
  Wallet,
  Clock,
  LayoutDashboard,
  Tags,
  BarChart3,
  Settings,
  Users
} from "lucide-react";
import type { AppData } from "./types";

export const EMPTY_DATA: AppData = {
  transactions: [],
  pendingPayments: [],
  categories: [],
  accounts: [],
  budgets: [],
  teamMembers: [],
  cashDistributions: []
};

export type Filter = "all" | "income" | "expense";

export type Tab =
  | "home"
  | "pending"
  | "analytics"
  | "distribution"
  | "budgets"
  | "categories"
  | "settings"
  | "help";

export const NAV_TABS: { id: Tab; label: string; Icon: typeof Wallet }[] = [
  { id: "home", label: "Home", Icon: LayoutDashboard },
  { id: "pending", label: "Pending", Icon: Clock },
  { id: "analytics", label: "Analytics", Icon: BarChart3 },
  { id: "distribution", label: "Distribution", Icon: Users },
  { id: "budgets", label: "Budgets", Icon: Wallet },
  { id: "categories", label: "Categories", Icon: Tags },
  { id: "settings", label: "Settings", Icon: Settings }
];

// A change is saved on the device at once. The cloud copy is uploaded once
// edits have paused for this long, so a burst of edits is one upload.
export const CLOUD_SAVE_QUIET_MS = 1500;

export type SyncState = "idle" | "syncing" | "synced" | "local" | "offline" | "error";

export const SYNC_LABELS: Record<SyncState, string> = {
  idle: "",
  syncing: "Syncing…",
  synced: "Saved to cloud",
  local: "Saved on device",
  offline: "Offline · saved on device",
  error: "Sync failed · tap to retry"
};
