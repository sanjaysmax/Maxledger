import type { HelpCategory, HelpTutorial } from "./helpTypes";
import { BASIC_TUTORIALS } from "./helpTutorialsBasics";
import { MORE_TUTORIALS } from "./helpTutorialsMore";
import { SETTINGS_TUTORIALS } from "./helpTutorialsSettings";

/** Order here is the order shown in the Help Center. */
export const HELP_CATEGORIES: HelpCategory[] = [
  {
    id: "getting-started",
    title: "Getting Started",
    summary: "The dashboard, balance and moving around.",
    icon: "rocket"
  },
  {
    id: "income-expenses",
    title: "Income and Expenses",
    summary: "Add, edit, search and filter transactions.",
    icon: "transactions"
  },
  {
    id: "pending-payments",
    title: "Pending Payments",
    summary: "Track dues, part-payments and receipts.",
    icon: "pending"
  },
  {
    id: "cash-distribution",
    title: "Cash Distribution",
    summary: "Events, team members and payouts.",
    icon: "distribution"
  },
  {
    id: "budgets",
    title: "Budgets",
    summary: "Set monthly limits and watch usage.",
    icon: "budgets"
  },
  {
    id: "recurring-entries",
    title: "Recurring Entries",
    summary: "Repeat income and expenses on a schedule.",
    icon: "recurring"
  },
  {
    id: "categories",
    title: "Categories",
    summary: "Organise income and expense categories.",
    icon: "categories"
  },
  {
    id: "analytics",
    title: "Analytics",
    summary: "Periods, totals, insights and charts.",
    icon: "analytics"
  },
  {
    id: "data-safety",
    title: "Data Safety and Security",
    summary: "Backups, restore, PIN and fingerprint.",
    icon: "security"
  },
  {
    id: "settings-account",
    title: "Settings and Account",
    summary: "What each Settings section does.",
    icon: "settings"
  }
];

/**
 * Tutorials written from the current source code. Only features that exist in
 * the app are described. All ten sections are written.
 */
export const HELP_TUTORIALS: HelpTutorial[] = [
  ...BASIC_TUTORIALS,
  ...MORE_TUTORIALS,
  ...SETTINGS_TUTORIALS
];
