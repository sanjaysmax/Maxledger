import { beforeEach, describe, expect, it, vi } from "vitest";

const store = new Map<string, string>();

const { fakeAuth, saveCloudDataMerged } = vi.hoisted(() => ({
  fakeAuth: { currentUser: null as { uid: string } | null },
  saveCloudDataMerged: vi.fn()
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
  getCloudData: vi.fn(),
  saveCloudDataMerged,
  createAutomaticCloudBackup: vi.fn()
}));

vi.mock("../ui/toast", () => ({ showToast: vi.fn() }));

import { hasCloudAccount, saveData, saveDataMerged } from "./storage";
import type { AppData } from "../../types";

const KEY = "maxledger_data_v2_u1";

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

const noteOf = (raw: string | undefined) =>
  (JSON.parse(raw ?? "{}") as { note?: string }).note;

describe("saveData split between device and cloud", () => {
  beforeEach(() => {
    store.clear();
    saveCloudDataMerged.mockReset();
    fakeAuth.currentUser = { uid: "u1" };
  });

  it("reports whether a cloud account is signed in", () => {
    expect(hasCloudAccount()).toBe(true);
    fakeAuth.currentUser = null;
    expect(hasCloudAccount()).toBe(false);
  });

  it("localOnly writes the device and never calls the cloud", async () => {
    const status = await saveData(ledger("a"), { localOnly: true });

    expect(status).toBe("local-only");
    expect(noteOf(store.get(KEY))).toBe("a");
    expect(saveCloudDataMerged).not.toHaveBeenCalled();
  });

  it("skipLocalWrite uploads without writing the device again", async () => {
    store.set(KEY, JSON.stringify({ marker: "untouched" }));
    saveCloudDataMerged.mockImplementation(async (_uid, data) => ({
      bytes: 10,
      merged: data
    }));

    const status = await saveData(ledger("a"), { skipLocalWrite: true });

    expect(status).toBe("synced");
    expect(saveCloudDataMerged).toHaveBeenCalledTimes(1);
    expect(store.get(KEY)).toBe(JSON.stringify({ marker: "untouched" }));
  });

  it("a slow cloud save does not overwrite a newer edit saved meanwhile", async () => {
    let release: () => void = () => {};

    saveCloudDataMerged.mockImplementation(
      () =>
        new Promise(resolve => {
          release = () =>
            resolve({ bytes: 10, merged: { ...ledger("from-other-phone") } });
        })
    );

    const upload = saveData(ledger("old"), { skipLocalWrite: true });

    await vi.waitFor(() => expect(saveCloudDataMerged).toHaveBeenCalled());

    // The person edits again while the upload is still running.
    await saveData(ledger("newer"), { localOnly: true });
    expect(noteOf(store.get(KEY))).toBe("newer");

    release();
    await upload;

    // The merged copy built from the old data must not replace the newer edit.
    expect(noteOf(store.get(KEY))).toBe("newer");
  });
});

describe("saveDataMerged hands back what other phones changed", () => {
  beforeEach(() => {
    store.clear();
    saveCloudDataMerged.mockReset();
    fakeAuth.currentUser = { uid: "u1" };
  });

  it("returns the merged ledger so the screen can show it", async () => {
    saveCloudDataMerged.mockResolvedValue({
      bytes: 10,
      merged: ledger("from-other-phone")
    });

    const result = await saveDataMerged(ledger("mine"), { skipLocalWrite: true });

    expect(result.status).toBe("synced");
    expect((result.merged as unknown as { note: string }).note).toBe("from-other-phone");
    expect(noteOf(store.get(KEY))).toBe("from-other-phone");
  });

  it("returns no merged ledger when nothing changed", async () => {
    saveCloudDataMerged.mockImplementation(async (_uid, data) => ({
      bytes: 10,
      merged: data
    }));

    const result = await saveDataMerged(ledger("same"), { skipLocalWrite: true });

    expect(result.status).toBe("synced");
    expect(result.merged).toBeUndefined();
  });

  it("returns no merged ledger when a newer edit was saved meanwhile", async () => {
    let release: () => void = () => {};

    saveCloudDataMerged.mockImplementation(
      () =>
        new Promise(resolve => {
          release = () => resolve({ bytes: 10, merged: ledger("from-other-phone") });
        })
    );

    const upload = saveDataMerged(ledger("old"), { skipLocalWrite: true });

    await vi.waitFor(() => expect(saveCloudDataMerged).toHaveBeenCalled());
    await saveData(ledger("newer"), { localOnly: true });

    release();
    const result = await upload;

    expect(result.merged).toBeUndefined();
    expect(noteOf(store.get(KEY))).toBe("newer");
  });

  it("a device-only save has no merged ledger", async () => {
    const result = await saveDataMerged(ledger("a"), { localOnly: true });

    expect(result).toEqual({ status: "local-only" });
  });
});
