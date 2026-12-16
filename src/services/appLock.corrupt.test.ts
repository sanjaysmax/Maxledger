import { beforeEach, describe, expect, it, vi } from "vitest";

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

const KEY = "maxledger_applock_v1";

// The lock keeps a cache in memory, so each test loads a fresh copy.
async function freshLock() {
  vi.resetModules();
  return import("./appLock");
}

describe("app lock with an unreadable saved record", () => {
  beforeEach(() => {
    store.clear();
  });

  it("stays locked when the record is not valid JSON", async () => {
    store.set(KEY, "{not json");
    const lock = await freshLock();

    const info = await lock.getAppLockInfo();

    expect(info.enabled).toBe(true);
    expect(info.hasPin).toBe(false);
    expect(await lock.verifyAppLockPin("1234")).toMatchObject({ ok: false });
  });

  it("stays locked when the record has the wrong shape", async () => {
    store.set(KEY, JSON.stringify({ v: 2, salt: 5 }));
    const lock = await freshLock();

    expect((await lock.getAppLockInfo()).enabled).toBe(true);
  });

  it("is off when there is no record at all", async () => {
    const lock = await freshLock();

    expect((await lock.getAppLockInfo()).enabled).toBe(false);
    expect(await lock.verifyAppLockPin("1234")).toEqual({ ok: true });
  });

  it("can be cleared with removeAppLock (the Can't unlock? path)", async () => {
    store.set(KEY, "{not json");
    const lock = await freshLock();

    await lock.removeAppLock();

    expect((await lock.getAppLockInfo()).enabled).toBe(false);
  });
});
