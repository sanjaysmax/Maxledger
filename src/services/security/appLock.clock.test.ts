import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const store = vi.hoisted(() => new Map<string, string>());
const clock = vi.hoisted(() => ({ elapsed: 100_000 as number | null }));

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

vi.mock("./secureClock", () => ({
  monotonicNowMs: async () => clock.elapsed
}));

import { getAppLockInfo, setAppLockPin, verifyAppLockPin } from "./appLock";

const KEY = "maxledger_applock_v1";
const WRONG = ["0001", "0002", "0003", "0004", "0005"];

async function startWait() {
  for (const pin of WRONG) await verifyAppLockPin(pin);
}

describe("PIN wait with a native timer", () => {
  beforeEach(async () => {
    store.clear();
    clock.elapsed = 100_000;
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-15T10:00:00Z"));
    await setAppLockPin("1234");
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps the wait when the phone date is moved forward", async () => {
    await startWait();

    // Someone sets the phone date a day ahead; the phone itself ran 5 seconds.
    vi.setSystemTime(new Date("2026-12-16T10:00:05Z"));
    clock.elapsed = 105_000;

    const result = await verifyAppLockPin("1234");
    expect(result.ok).toBe(false);
    expect(result).toMatchObject({ wait: 25 });
    expect((await getAppLockInfo()).waitSeconds).toBe(25);
  });

  it("ends the wait after the full time even if the date did not move", async () => {
    await startWait();
    clock.elapsed = 100_000 + 31_000;

    expect(await verifyAppLockPin("1234")).toEqual({ ok: true });
  });

  it("uses the phone clock again after a restart", async () => {
    await startWait();

    // Restart: the native timer starts from small numbers again.
    clock.elapsed = 4_000;
    vi.setSystemTime(new Date("2026-12-15T10:00:10Z"));

    expect((await getAppLockInfo()).waitSeconds).toBe(20);
  });

  it("clears the timer fields after a correct PIN", async () => {
    await startWait();
    clock.elapsed = 100_000 + 31_000;
    await verifyAppLockPin("1234");

    const record = JSON.parse(store.get(KEY) ?? "{}");
    expect(record.lockedUntil).toBe(0);
    expect(record.lockedUntilElapsed).toBeUndefined();
    expect(record.lockStartElapsed).toBeUndefined();
  });

  it("still works with no native timer (web or a failed call)", async () => {
    clock.elapsed = null;
    await startWait();

    vi.setSystemTime(new Date("2026-12-15T10:00:10Z"));
    expect((await getAppLockInfo()).waitSeconds).toBe(20);
  });
});
