import { beforeEach, describe, expect, it, vi } from "vitest";

const store = new Map<string, string>();

vi.mock("@capacitor/preferences", () => ({
  Preferences: {
    get: async ({ key }: { key: string }) => ({ value: store.get(key) ?? null }),
    set: async ({ key, value }: { key: string; value: string }) => {
      store.set(key, value);
    }
  }
}));

vi.mock("./supabase", () => ({
  auth: { currentUser: null },
  getCloudData: vi.fn(),
  saveCloudData: vi.fn(),
  saveCloudDataMerged: vi.fn(),
  createAutomaticCloudBackup: vi.fn()
}));

vi.mock("./toast", () => ({ showToast: vi.fn() }));

import { loadData, LocalDataUnreadableError } from "./storage";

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

describe("loadData with old and new local copies", () => {
  beforeEach(() => store.clear());

  it("uses the new copy when it is readable", async () => {
    store.set(V2, JSON.stringify({ ...ledger("new"), dataVersion: 2 }));
    store.set(V1, JSON.stringify(ledger("old")));

    const data = await loadData();

    expect((data as unknown as { note: string }).note).toBe("new");
  });

  it("moves the old copy across when there is no new copy", async () => {
    store.set(V1, JSON.stringify(ledger("old")));

    const data = await loadData();

    expect((data as unknown as { note: string }).note).toBe("old");
    expect(store.has(V2)).toBe(true);
    expect(store.get(V1)).toBe(JSON.stringify(ledger("old")));
  });

  it("does not use the old copy when the new copy cannot be read", async () => {
    store.set(V2, "{ half written");
    store.set(V1, JSON.stringify(ledger("old")));

    await expect(loadData()).rejects.toBeInstanceOf(LocalDataUnreadableError);

    // Nothing was written over the unreadable new copy.
    expect(store.get(V2)).toBe("{ half written");
  });

  it("does not use the old copy when the new copy is from a newer app version", async () => {
    const newer = JSON.stringify({ ...ledger("future"), dataVersion: 99 });

    store.set(V2, newer);
    store.set(V1, JSON.stringify(ledger("old")));

    await expect(loadData()).rejects.toBeInstanceOf(LocalDataUnreadableError);
    expect(store.get(V2)).toBe(newer);
  });

  it("starts empty when nothing is stored", async () => {
    const data = await loadData();

    expect(data.transactions).toEqual([]);
    expect(store.size).toBe(0);
  });
});
