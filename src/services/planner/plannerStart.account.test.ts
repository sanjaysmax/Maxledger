// MAX-AUDIT-114: one account must never see another's starting amount.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { localKeysForUser } from "../cloud/accountKeys";
import { loadPlannerStart, savePlannerStart } from "./plannerStart";

const store = vi.hoisted(() => new Map<string, string>());

vi.mock("@capacitor/preferences", () => ({
  Preferences: {
    get: async ({ key }: { key: string }) => ({ value: store.get(key) ?? null }),
    set: async ({ key, value }: { key: string; value: string }) => {
      store.set(key, value);
    },
    remove: async ({ key }: { key: string }) => {
      store.delete(key);
    }
  }
}));

describe("forecast starting amount", () => {
  beforeEach(() => store.clear());

  it("is kept separately for each account", async () => {
    await savePlannerStart("a", { paise: 500, setOn: "2026-12-01" });

    expect(await loadPlannerStart("b")).toBeNull();

    expect((await loadPlannerStart("a"))?.paise).toBe(500);
  });

  it("is removed with the account", async () => {
    await savePlannerStart("a", { paise: 500, setOn: "2026-12-01" });

    expect(localKeysForUser("a")).toEqual(expect.arrayContaining([...store.keys()]));
  });

  it("drops the old amount that was shared by the whole phone", async () => {
    store.set("maxledger_planner_start_paise", "900");

    expect(await loadPlannerStart("a")).toBeNull();
    expect(store.size).toBe(0);
  });
});
