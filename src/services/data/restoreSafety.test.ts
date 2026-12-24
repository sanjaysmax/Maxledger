import { describe, expect, it, vi } from "vitest";
import type { AppData } from "../../types";
import { hasUserData, saveSafetyCopy } from "./restoreSafety";

const withRecords = {
  transactions: [{ id: "t1" }],
  pendingPayments: []
} as unknown as AppData;
const empty = { transactions: [], pendingPayments: [] } as unknown as AppData;

function actions(overrides = {}) {
  return {
    hasCloudAccount: vi.fn(() => true),
    saveToCloud: vi.fn(async () => undefined),
    saveToFile: vi.fn(async () => true),
    ...overrides
  };
}

describe("saveSafetyCopy before a file restore", () => {
  it("makes no copy when there is nothing to lose", async () => {
    const a = actions();

    expect(await saveSafetyCopy(empty, a)).toBe("not-needed");
    expect(a.saveToCloud).not.toHaveBeenCalled();
    expect(a.saveToFile).not.toHaveBeenCalled();
  });

  it("saves the current data to the cloud when signed in", async () => {
    const a = actions();

    expect(await saveSafetyCopy(withRecords, a)).toBe("saved-cloud");
    expect(a.saveToCloud).toHaveBeenCalledWith(withRecords);
    expect(a.saveToFile).not.toHaveBeenCalled();
  });

  it("saves a file when signed out", async () => {
    const a = actions({ hasCloudAccount: vi.fn(() => false) });

    expect(await saveSafetyCopy(withRecords, a)).toBe("saved-file");
    expect(a.saveToCloud).not.toHaveBeenCalled();
    expect(a.saveToFile).toHaveBeenCalledWith(withRecords);
  });

  it("falls back to a file when the cloud save fails (offline)", async () => {
    const a = actions({
      saveToCloud: vi.fn(async () => {
        throw new Error("offline");
      })
    });

    expect(await saveSafetyCopy(withRecords, a)).toBe("saved-file");
    expect(a.saveToFile).toHaveBeenCalledTimes(1);
  });

  it("reports failure when neither copy can be saved", async () => {
    const a = actions({
      saveToCloud: vi.fn(async () => {
        throw new Error("offline");
      }),
      saveToFile: vi.fn(async () => false)
    });

    expect(await saveSafetyCopy(withRecords, a)).toBe("failed");
  });

  it("reports failure when saving the file throws", async () => {
    const a = actions({
      hasCloudAccount: vi.fn(() => false),
      saveToFile: vi.fn(async () => {
        throw new Error("disk full");
      })
    });

    expect(await saveSafetyCopy(withRecords, a)).toBe("failed");
  });
});

describe("hasUserData (audit 021)", () => {
  const base = {
    transactions: [],
    pendingPayments: [],
    categories: [],
    accounts: [],
    budgets: []
  };

  it("is false for a ledger with nothing the user made", () => {
    expect(hasUserData(base as unknown as AppData)).toBe(false);
  });

  it.each([
    ["events", { cashDistributions: [{ id: "e1" }] }],
    ["budgets", { budgets: [{ id: "b1" }] }],
    ["accounts", { accounts: [{ id: "a1" }] }],
    ["team members", { teamMembers: [{ id: "m1" }] }],
    ["recurring entries", { recurringEntries: [{ id: "r1" }] }],
    ["event clients", { eventClients: [{ id: "c1" }] }],
    ["a custom category", { categories: [{ id: "custom-1" }] }],
    ["a custom event category", { eventCategories: [{ id: "x", name: "Gala" }] }]
  ])("is true when the ledger holds only %s", (_label, extra) => {
    expect(hasUserData({ ...base, ...extra } as unknown as AppData)).toBe(true);
  });

  it("ignores the starter categories", () => {
    const starter = {
      ...base,
      categories: [{ id: "income-salary" }],
      eventCategories: [{ id: "p", name: "Wedding" }]
    };

    expect(hasUserData(starter as unknown as AppData)).toBe(false);
  });

  it("makes a safety copy for a ledger with only events", async () => {
    const onlyEvents = {
      ...base,
      cashDistributions: [{ id: "e1" }]
    } as unknown as AppData;
    const a = actions();

    expect(await saveSafetyCopy(onlyEvents, a)).toBe("saved-cloud");
    expect(a.saveToCloud).toHaveBeenCalledWith(onlyEvents);
  });
});
