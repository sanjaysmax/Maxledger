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

import { getAppLockInfo, setAppLockPin, verifyAppLockPin } from "./appLock";

describe("verifyAppLockPin with guesses sent at the same time", () => {
  beforeEach(async () => {
    store.clear();
    await setAppLockPin("1234");
  });

  it("counts every parallel wrong guess, not just one", async () => {
    const results = await Promise.all(
      ["0001", "0002", "0003", "0004", "0005"].map(pin => verifyAppLockPin(pin))
    );

    // Five wrong guesses in a row start the 30 second wait. If they were counted
    // as one failure, the wait would never start.
    expect(results.every(result => !result.ok)).toBe(true);
    expect(results[4]).toMatchObject({ ok: false, wait: 30 });

    const record = JSON.parse(store.get("maxledger_applock_v1") ?? "{}");
    expect(record.failed).toBe(5);
  });

  it("rejects even the right PIN while the wait is running", async () => {
    for (const pin of ["0001", "0002", "0003", "0004", "0005"]) {
      await verifyAppLockPin(pin);
    }

    expect(await verifyAppLockPin("1234")).toMatchObject({ ok: false });
  });

  it("accepts the right PIN and resets the count", async () => {
    await verifyAppLockPin("0001");

    expect(await verifyAppLockPin("1234")).toEqual({ ok: true });
    expect(JSON.parse(store.get("maxledger_applock_v1") ?? "{}").failed).toBe(0);
    expect((await getAppLockInfo()).enabled).toBe(true);
  });
});
