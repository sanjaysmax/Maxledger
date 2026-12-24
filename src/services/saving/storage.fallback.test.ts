import { beforeEach, describe, expect, it, vi } from "vitest";

const prefs = new Map<string, string>();
const local = new Map<string, string>();

vi.mock("@capacitor/preferences", () => ({
  Preferences: {
    get: async ({ key }: { key: string }) => ({ value: prefs.get(key) ?? null }),
    set: async () => {
      throw new Error("Preferences is full");
    },
    remove: async ({ key }: { key: string }) => {
      prefs.delete(key);
    }
  }
}));

vi.mock("../cloud/supabase", () => ({
  auth: { currentUser: null },
  getCloudData: vi.fn(),
  saveCloudDataMerged: vi.fn(),
  createAutomaticCloudBackup: vi.fn()
}));

vi.mock("../ui/toast", () => ({ showToast: vi.fn() }));

import { loadData, saveData } from "./storage";
import type { AppData } from "../../types";

const KEY = "maxledger_data_v2_guest";

const ledger = (note: string) =>
  ({
    transactions: [],
    pendingPayments: [],
    categories: [],
    accounts: [],
    budgets: [],
    teamMembers: [],
    cashDistributions: [],
    deletedTransactionIds: [],
    note
  }) as unknown as AppData;

describe("save when Preferences fails and localStorage takes over", () => {
  beforeEach(() => {
    prefs.clear();
    local.clear();

    vi.stubGlobal("localStorage", {
      getItem: (key: string) => local.get(key) ?? null,
      setItem: (key: string, value: string) => {
        local.set(key, value);
      },
      removeItem: (key: string) => {
        local.delete(key);
      }
    });
  });

  it("does not let an older Preferences copy hide the newer one on the next read", async () => {
    prefs.set(KEY, JSON.stringify({ ...ledger("old"), dataVersion: 2 }));

    await saveData(ledger("new"));

    expect(prefs.has(KEY)).toBe(false);

    const loaded = (await loadData()) as unknown as { note: string };

    expect(loaded.note).toBe("new");
  });
});
