import { beforeEach, describe, expect, it, vi } from "vitest";

const prefs = new Map<string, string>();
const local = new Map<string, string>();
const broken = vi.hoisted(() => ({ prefs: false, local: false }));

vi.mock("@capacitor/preferences", () => ({
  Preferences: {
    get: async ({ key }: { key: string }) => {
      if (broken.prefs) throw new Error("read failed");
      return { value: prefs.get(key) ?? null };
    },
    set: async ({ key, value }: { key: string; value: string }) => {
      prefs.set(key, value);
    }
  }
}));

vi.mock("../cloud/supabase", () => ({
  auth: { currentUser: null },
  getCloudData: vi.fn(),
  saveCloudDataMerged: vi.fn(),
  createAutomaticCloudBackup: vi.fn(),
  createCloudBackup: vi.fn()
}));

vi.mock("../ui/toast", () => ({ showToast: vi.fn() }));

import type { AppData } from "../../types";
import {
  loadData,
  LocalDataUnreadableError,
  readRawLocalData,
  saveData
} from "./storage";

const V2 = "maxledger_data_v2_guest";
const V1 = "maxledger_data_v1_guest";

const ledger = (note: string) => ({
  transactions: [],
  pendingPayments: [],
  categories: [],
  accounts: [],
  budgets: [],
  teamMembers: [],
  cashDistributions: [],
  deletedTransactionIds: [],
  note
});
const stored = (note: string) => JSON.stringify({ ...ledger(note), dataVersion: 2 });

beforeEach(() => {
  prefs.clear();
  local.clear();
  broken.prefs = false;
  broken.local = false;
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => {
      if (broken.local) throw new Error("read failed");
      return local.get(key) ?? null;
    },
    setItem: (key: string, value: string) => {
      local.set(key, value);
    },
    removeItem: (key: string) => {
      local.delete(key);
    }
  });
});

describe("a ledger that cannot be read is never treated as no ledger", () => {
  it("stops when the phone storage fails and there is no other copy", async () => {
    prefs.set(V2, stored("real"));
    broken.prefs = true;

    await expect(loadData()).rejects.toBeInstanceOf(LocalDataUnreadableError);
  });

  it("stops when both storages fail", async () => {
    broken.prefs = true;
    broken.local = true;

    await expect(loadData()).rejects.toBeInstanceOf(LocalDataUnreadableError);
  });

  it("does not use an older second copy when the main copy is damaged", async () => {
    prefs.set(V2, "{ half written");
    local.set(V2, stored("older"));

    await expect(loadData()).rejects.toBeInstanceOf(LocalDataUnreadableError);
    expect(prefs.get(V2)).toBe("{ half written");
  });

  it("stops when the only copy is the old format and it is damaged", async () => {
    prefs.set(V1, "{ half written");

    await expect(loadData()).rejects.toBeInstanceOf(LocalDataUnreadableError);
    await expect(readRawLocalData()).resolves.toBe("{ half written");
  });

  it("removes the stale second copy once the main storage works again", async () => {
    local.set(V2, stored("older"));

    await saveData(ledger("newer") as unknown as AppData);

    expect(local.has(V2)).toBe(false);
  });

  it("still starts empty on a new install", async () => {
    await expect(loadData()).resolves.toMatchObject({ transactions: [] });
  });
});
