import { beforeEach, describe, expect, it, vi } from "vitest";

const store = new Map<string, string>();

const h = vi.hoisted(() => ({
  fakeAuth: { currentUser: null as { uid: string } | null },
  getCloudData: vi.fn(),
  saveCloudDataMerged: vi.fn(),
  createAutomaticCloudBackup: vi.fn(),
  createCloudBackup: vi.fn()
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
  auth: h.fakeAuth,
  getCloudData: h.getCloudData,
  saveCloudDataMerged: h.saveCloudDataMerged,
  createAutomaticCloudBackup: h.createAutomaticCloudBackup,
  createCloudBackup: h.createCloudBackup
}));

vi.mock("../ui/toast", () => ({ showToast: vi.fn() }));

import type { AppData } from "../../types";
import { encodeLedger } from "../data/ledgerFormat";

const ledger = (id: string): AppData => ({
  transactions: [
    {
      id,
      title: id,
      amount: 100,
      category: "Food",
      type: "expense",
      date: "2026-11-01",
      createdAt: 1,
      updatedAt: 1
    }
  ],
  pendingPayments: [],
  categories: [],
  accounts: [],
  budgets: [],
  teamMembers: [],
  cashDistributions: [],
  deletedTransactionIds: []
});

const key = (uid: string) => `maxledger_data_v2_${uid}`;
const signIn = (uid: string | null) => {
  h.fakeAuth.currentUser = uid ? { uid } : null;
};
const seed = (uid: string, id: string) =>
  store.set(key(uid), JSON.stringify(encodeLedger(ledger(id))));

/** The ledger loaded for account "a". */
async function loadedAsA() {
  vi.resetModules();
  const storage = await import("./storage");
  signIn("a");
  seed("a", "from-a");
  h.getCloudData.mockResolvedValue(null);
  await storage.loadData();
  h.saveCloudDataMerged.mockClear();
  return storage;
}

beforeEach(() => {
  store.clear();
  vi.clearAllMocks();
  h.saveCloudDataMerged.mockImplementation(async (_uid: string, local: AppData) => ({
    bytes: 10,
    merged: local
  }));
});

describe("a change of account never moves data between accounts", () => {
  it("does not upload when the account changes during the device write", async () => {
    const { saveDataMerged } = await loadedAsA();

    const saving = saveDataMerged(ledger("new-a"));
    signIn("b");

    expect((await saving).status).toBe("local-only");
    expect(h.saveCloudDataMerged).not.toHaveBeenCalled();
    expect(store.get(key("a"))).toContain("new-a");
    expect(store.has(key("b"))).toBe(false);
  });

  it("writes a late save to the account the ledger belongs to", async () => {
    const { saveDataMerged } = await loadedAsA();
    signIn("b");

    await saveDataMerged(ledger("late-a"));

    expect(h.saveCloudDataMerged).not.toHaveBeenCalled();
    expect(store.get(key("a"))).toContain("late-a");
    expect(store.has(key("b"))).toBe(false);
  });

  it("leaves the guest ledger alone when a signs out around a save", async () => {
    const { saveDataMerged } = await loadedAsA();
    seed("guest", "from-guest");
    const guest = store.get(key("guest"));

    const during = saveDataMerged(ledger("during-a"));
    signIn(null);
    await during;
    await saveDataMerged(ledger("after-a"));

    expect(store.get(key("guest"))).toBe(guest);
    expect(store.get(key("a"))).toContain("after-a");
    expect(h.saveCloudDataMerged).not.toHaveBeenCalled();
  });

  it.each(["b", null])(
    "does not copy the cloud result to %s after a switch mid-upload",
    async next => {
      const { saveDataMerged } = await loadedAsA();
      h.saveCloudDataMerged.mockImplementation(async () => {
        signIn(next);
        return { bytes: 10, merged: ledger("merged-a") };
      });

      const result = await saveDataMerged(ledger("new-a"));

      expect(result.merged).toBeUndefined();
      expect(store.has(key(next ?? "guest"))).toBe(false);
      expect(h.createAutomaticCloudBackup).not.toHaveBeenCalled();
    }
  );

  it("does not upload a's ledger when the account changes while loading", async () => {
    vi.resetModules();
    const { loadData } = await import("./storage");
    signIn("a");
    seed("a", "from-a");

    const loading = loadData();
    signIn("b");
    await loading;

    expect(h.getCloudData).not.toHaveBeenCalledWith("b");
    expect(h.saveCloudDataMerged).not.toHaveBeenCalledWith(
      "b",
      expect.anything(),
      expect.anything()
    );
    expect(store.has(key("b"))).toBe(false);
  });

  it("refuses a safety copy for another account", async () => {
    const { saveCloudSafetyCopy } = await loadedAsA();
    signIn("b");

    await expect(saveCloudSafetyCopy(ledger("from-a"))).rejects.toThrow();
    expect(h.createCloudBackup).not.toHaveBeenCalled();
  });
});
