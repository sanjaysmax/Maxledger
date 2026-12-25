import { beforeEach, describe, expect, it, vi } from "vitest";

const store = new Map<string, string>();

const {
  fakeAuth,
  getCloudData,
  saveCloudDataMerged,
  createAutomaticCloudBackup,
  createCloudBackup,
  toast
} = vi.hoisted(() => ({
  fakeAuth: { currentUser: null as { uid: string } | null },
  getCloudData: vi.fn(),
  saveCloudDataMerged: vi.fn(),
  createAutomaticCloudBackup: vi.fn(),
  createCloudBackup: vi.fn(),
  toast: vi.fn()
}));

vi.mock("@capacitor/preferences", () => ({
  Preferences: {
    get: async ({ key }: { key: string }) => ({ value: store.get(key) ?? null }),
    set: async ({ key, value }: { key: string; value: string }) => {
      store.set(key, value);
    }
  }
}));

vi.mock("../cloud/supabase", () => ({
  auth: fakeAuth,
  getCloudData,
  saveCloudDataMerged,
  createAutomaticCloudBackup,
  createCloudBackup
}));

vi.mock("../ui/toast", () => ({ showToast: toast }));

import type { AppData, Transaction } from "../../types";
import { mergeWithCloud } from "../data/dataMerge";
import { encodeLedger } from "../data/ledgerFormat";

import type * as StorageModule from "./storage";

type Storage = typeof StorageModule;

const KEY = "maxledger_data_v2_u1";

const tx = (id: string): Transaction => ({
  id,
  title: id,
  amount: 100,
  category: "Food",
  type: "expense",
  date: "2026-11-01",
  createdAt: 1,
  updatedAt: 1
});

const ledger = (ids: string[], extra: Partial<AppData> = {}): AppData =>
  ({
    transactions: ids.map(tx),
    pendingPayments: [],
    categories: [],
    accounts: [],
    budgets: [],
    teamMembers: [],
    cashDistributions: [],
    deletedTransactionIds: [],
    ...extra
  }) as unknown as AppData;

const idsOf = (data: AppData) => data.transactions.map(item => item.id).sort();

async function freshStorage(): Promise<Storage> {
  // A fresh module each time: the automatic-backup timer lives in the module.
  vi.resetModules();
  return import("./storage");
}

beforeEach(() => {
  store.clear();
  getCloudData.mockReset();
  saveCloudDataMerged.mockReset();
  createAutomaticCloudBackup.mockReset();
  createCloudBackup.mockReset();
  createCloudBackup.mockResolvedValue(undefined);
  toast.mockReset();
  fakeAuth.currentUser = { uid: "u1" };

  saveCloudDataMerged.mockImplementation(async (_uid: string, local: AppData) => ({
    bytes: 10,
    merged: local
  }));
});

describe("loadData with a cloud account", () => {
  async function seedLocal(data: AppData) {
    store.set(KEY, JSON.stringify(encodeLedger(data)));
  }

  it("returns the device copy when signed out and never asks the cloud", async () => {
    fakeAuth.currentUser = null;
    const { loadData } = await freshStorage();

    await loadData();

    expect(getCloudData).not.toHaveBeenCalled();
  });

  it("creates the cloud copy from the device when none exists yet", async () => {
    await seedLocal(ledger(["a"]));
    getCloudData.mockResolvedValue(null);
    saveCloudDataMerged.mockImplementation(async (_u: string, local: AppData) => ({
      bytes: 10,
      merged: local
    }));
    const { loadData } = await freshStorage();

    const loaded = await loadData();

    expect(idsOf(loaded)).toEqual(["a"]);
    expect(saveCloudDataMerged).toHaveBeenCalledTimes(1);
  });

  it("keeps the device copy when the cloud copy is not recognised", async () => {
    await seedLocal(ledger(["a"]));
    getCloudData.mockResolvedValue({ data: { nonsense: true }, updatedAt: "x" });
    const { loadData } = await freshStorage();

    const loaded = await loadData();

    expect(idsOf(loaded)).toEqual(["a"]);
    expect(saveCloudDataMerged).not.toHaveBeenCalled();
  });

  it("merges the cloud copy with the device copy and saves the result", async () => {
    await seedLocal(ledger(["local-only"]));
    getCloudData.mockResolvedValue({ data: ledger(["cloud-only"]), updatedAt: "x" });
    saveCloudDataMerged.mockImplementation(async (_u: string, merged: AppData) => ({
      bytes: 10,
      merged
    }));
    const { loadData } = await freshStorage();

    const loaded = await loadData();

    expect(idsOf(loaded)).toEqual(["cloud-only", "local-only"]);
    expect(store.get(KEY)).toContain("cloud-only");
  });

  it("lets a restore already in the cloud replace the device copy (restore marker)", async () => {
    await seedLocal(ledger(["old-local"], { restoreEpoch: 100 }));
    getCloudData.mockResolvedValue({
      data: ledger(["restored"], { restoreEpoch: 200 }),
      updatedAt: "x"
    });
    saveCloudDataMerged.mockImplementation(async (_u: string, merged: AppData) => ({
      bytes: 10,
      merged
    }));
    const { loadData } = await freshStorage();

    const loaded = await loadData();

    expect(idsOf(loaded)).toEqual(["restored"]);
  });

  it("falls back to the device copy when the cloud cannot be reached", async () => {
    await seedLocal(ledger(["a"]));
    getCloudData.mockRejectedValue(new Error("offline"));
    const { loadData } = await freshStorage();

    const loaded = await loadData();

    expect(idsOf(loaded)).toEqual(["a"]);
  });
});

describe("saveDataMerged after the cloud save", () => {
  it("warns when the compressed ledger is close to the cloud limit", async () => {
    saveCloudDataMerged.mockImplementation(async (_u: string, local: AppData) => ({
      bytes: 17_000_000,
      merged: local
    }));
    const { saveDataMerged } = await freshStorage();

    await saveDataMerged(ledger(["a"]));

    expect(toast).toHaveBeenCalledTimes(1);
    expect(String(toast.mock.calls[0][0])).toContain("Cloud sync stops");
  });

  it("does not warn for a normal-sized ledger", async () => {
    saveCloudDataMerged.mockImplementation(async (_u: string, local: AppData) => ({
      bytes: 5_000,
      merged: local
    }));
    const { saveDataMerged } = await freshStorage();

    await saveDataMerged(ledger(["a"]));

    expect(toast).not.toHaveBeenCalled();
  });

  it("takes an automatic backup, but not twice within 15 minutes", async () => {
    saveCloudDataMerged.mockImplementation(async (_u: string, local: AppData) => ({
      bytes: 10,
      merged: local
    }));
    const { saveDataMerged } = await freshStorage();

    await saveDataMerged(ledger(["a"]));
    await saveDataMerged(ledger(["a", "b"]));

    expect(createAutomaticCloudBackup).toHaveBeenCalledTimes(1);
  });

  it("still reports a successful sync when the automatic backup fails", async () => {
    saveCloudDataMerged.mockImplementation(async (_u: string, local: AppData) => ({
      bytes: 10,
      merged: local
    }));
    createAutomaticCloudBackup.mockRejectedValue(new Error("backup down"));
    const { saveDataMerged } = await freshStorage();
    const quiet = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const result = await saveDataMerged(ledger(["a"]));

    expect(result.status).toBe("synced");
    quiet.mockRestore();
  });

  it("explains that the data is safe on the device when the cloud save fails", async () => {
    saveCloudDataMerged.mockRejectedValue(new Error("Cloud sync is busy right now."));
    const { saveDataMerged } = await freshStorage();
    const quiet = vi.spyOn(console, "error").mockImplementation(() => undefined);

    await expect(saveDataMerged(ledger(["a"]))).rejects.toThrow(
      "Local data is safe, but cloud sync failed: Cloud sync is busy right now."
    );
    expect(store.get(KEY)).toBeDefined();
    quiet.mockRestore();
  });
});

describe("cloud sync through the real merge rules", () => {
  it("does not bring back an entry deleted on another device", async () => {
    const cloud = ledger([], { deletedTransactionIds: ["gone"] });
    const merged = mergeWithCloud(ledger(["gone", "kept"]), cloud);

    expect(idsOf(merged)).toEqual(["kept"]);
  });

  it("a restore marker from a far-ahead clock does not hide a later restore", async () => {
    const { nextRestoreEpoch } = await import("../data/dataMerge");
    const farFuture = Date.now() + 90 * 24 * 60 * 60 * 1000;

    const later = nextRestoreEpoch([farFuture]);
    const merged = mergeWithCloud(
      ledger(["later-restore"], { restoreEpoch: later }),
      ledger(["poisoned"], { restoreEpoch: farFuture })
    );

    expect(idsOf(merged)).toEqual(["later-restore"]);
  });
});

describe("safety copies (audit 023 and 001)", () => {
  it("saves the file-restore safety copy with the pre_restore kind", async () => {
    const { saveCloudSafetyCopy } = await freshStorage();
    const current = ledger(["keep-me"]);

    await saveCloudSafetyCopy(current);

    expect(createCloudBackup).toHaveBeenCalledWith("u1", current, "pre_restore");
  });

  it("keeps a copy of this phone's edits when another phone's restore wins a save", async () => {
    saveCloudDataMerged.mockImplementation(
      async (_u: string, local: AppData, merge: (a: AppData, b: unknown) => AppData) => ({
        bytes: 10,
        merged: merge(local, ledger(["restored"], { restoreEpoch: Date.now() }))
      })
    );
    const { saveDataMerged } = await freshStorage();
    const mine = ledger(["unsynced-edit"]);

    await saveDataMerged(mine);

    expect(createCloudBackup).toHaveBeenCalledTimes(1);
    const [, saved, kind] = createCloudBackup.mock.calls[0];

    expect(kind).toBe("pre_restore");
    expect(idsOf(saved as AppData)).toEqual(["unsynced-edit"]);
  });

  it("makes no extra copy when nothing was discarded", async () => {
    saveCloudDataMerged.mockImplementation(
      async (_u: string, local: AppData, merge: (a: AppData, b: unknown) => AppData) => ({
        bytes: 10,
        merged: merge(local, ledger(["other"]))
      })
    );
    const { saveDataMerged } = await freshStorage();

    await saveDataMerged(ledger(["mine"]));

    expect(createCloudBackup).not.toHaveBeenCalled();
  });
});
