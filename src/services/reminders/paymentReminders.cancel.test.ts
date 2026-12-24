import { beforeEach, describe, expect, it, vi } from "vitest";

const { state } = vi.hoisted(() => ({
  state: {
    native: true,
    pending: [] as Array<{ id: number }>,
    cancelled: [] as number[],
    prefs: new Map<string, string>(),
    failPending: false
  }
}));

vi.mock("@capacitor/core", () => ({
  Capacitor: { isNativePlatform: () => state.native }
}));

vi.mock("@capacitor/preferences", () => ({
  Preferences: {
    get: async ({ key }: { key: string }) => ({ value: state.prefs.get(key) ?? null }),
    set: async ({ key, value }: { key: string; value: string }) => {
      state.prefs.set(key, value);
    }
  }
}));

vi.mock("@capacitor/local-notifications", () => ({
  LocalNotifications: {
    getPending: async () => {
      if (state.failPending) throw new Error("plugin unavailable");
      return { notifications: state.pending };
    },
    cancel: async ({ notifications }: { notifications: Array<{ id: number }> }) => {
      state.cancelled.push(...notifications.map(n => n.id));
    },
    checkPermissions: async () => ({ display: "granted" }),
    createChannel: async () => undefined,
    schedule: async () => undefined,
    addListener: async () => ({ remove: async () => undefined })
  }
}));

vi.mock("../cloud/supabase", () => ({ auth: { currentUser: { uid: "u1" } } }));

import {
  accountChanged,
  cancelAllReminders,
  syncPaymentReminders
} from "./paymentReminders";

describe("cancelAllReminders", () => {
  beforeEach(() => {
    state.native = true;
    state.pending = [{ id: 1 }, { id: 2 }, { id: 3 }];
    state.cancelled = [];
    state.prefs.clear();
    state.failPending = false;
  });

  it("cancels every scheduled reminder", async () => {
    await cancelAllReminders();

    expect(state.cancelled).toEqual([1, 2, 3]);
  });

  it("still cancels when every reminder switch is off", async () => {
    // syncPaymentReminders returns early in this case and never cancels.
    await syncPaymentReminders([], []);
    expect(state.cancelled).toEqual([]);

    await cancelAllReminders();

    expect(state.cancelled).toEqual([1, 2, 3]);
  });

  it("does nothing on the web", async () => {
    state.native = false;

    await cancelAllReminders();

    expect(state.cancelled).toEqual([]);
  });

  it("does not throw when the notification plugin fails", async () => {
    state.failPending = true;

    await expect(cancelAllReminders()).resolves.toBeUndefined();
  });
});

describe("accountChanged", () => {
  it("is true when someone signs out or another account signs in", () => {
    expect(accountChanged("u1", null)).toBe(true);
    expect(accountChanged("u1", "u2")).toBe(true);
  });

  it("is false at first start, for the same account, and for a guest start", () => {
    expect(accountChanged(null, null)).toBe(false);
    expect(accountChanged(null, "u1")).toBe(false);
    expect(accountChanged("u1", "u1")).toBe(false);
  });
});
