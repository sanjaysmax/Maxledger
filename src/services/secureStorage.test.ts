import { beforeEach, describe, expect, it, vi } from "vitest";

const { platform, preferences, plugin } = vi.hoisted(() => ({
  platform: { native: false, available: false },
  preferences: new Map<string, string>(),
  plugin: {
    store: new Map<string, string>(),
    get: vi.fn(),
    set: vi.fn(),
    remove: vi.fn()
  }
}));

vi.mock("@capacitor/core", () => ({
  Capacitor: {
    isNativePlatform: () => platform.native,
    isPluginAvailable: () => platform.available
  },
  registerPlugin: vi.fn(() => plugin)
}));

vi.mock("@capacitor/preferences", () => ({
  Preferences: {
    get: async ({ key }: { key: string }) => ({ value: preferences.get(key) ?? null }),
    set: async ({ key, value }: { key: string; value: string }) => {
      preferences.set(key, value);
    },
    remove: async ({ key }: { key: string }) => {
      preferences.delete(key);
    }
  }
}));

async function loadStore(native: boolean, available: boolean) {
  platform.native = native;
  platform.available = available;
  vi.resetModules();

  return (await import("./secureStorage")).sessionStorageStore;
}

beforeEach(() => {
  preferences.clear();
  plugin.store.clear();
  plugin.get.mockReset();
  plugin.set.mockReset();
  plugin.remove.mockReset();
  plugin.get.mockImplementation(async ({ key }: { key: string }) => ({
    value: plugin.store.get(key)
  }));
  plugin.set.mockImplementation(
    async ({ key, value }: { key: string; value: string }) => {
      plugin.store.set(key, value);
    }
  );
  plugin.remove.mockImplementation(async ({ key }: { key: string }) => {
    plugin.store.delete(key);
  });
});

describe("sessionStorageStore on the web", () => {
  it("keeps the session in Preferences and never touches the plugin", async () => {
    const store = await loadStore(false, false);

    await store.set("session", "abc");

    expect(preferences.get("session")).toBe("abc");
    expect(await store.get("session")).toBe("abc");

    await store.remove("session");

    expect(await store.get("session")).toBeNull();
    expect(plugin.get).not.toHaveBeenCalled();
    expect(plugin.set).not.toHaveBeenCalled();
  });

  it("stays in Preferences on a phone where the plugin is missing", async () => {
    const store = await loadStore(true, false);

    await store.set("session", "abc");

    expect(preferences.get("session")).toBe("abc");
    expect(plugin.set).not.toHaveBeenCalled();
  });
});

describe("sessionStorageStore on a phone with the Keystore plugin", () => {
  it("saves in the plugin and leaves nothing in Preferences", async () => {
    const store = await loadStore(true, true);

    await store.set("session", "abc");

    expect(plugin.store.get("session")).toBe("abc");
    expect(preferences.has("session")).toBe(false);
    expect(await store.get("session")).toBe("abc");
  });

  it("moves a session saved by an older version into the plugin", async () => {
    preferences.set("session", "old-session");
    const store = await loadStore(true, true);

    expect(await store.get("session")).toBe("old-session");
    expect(plugin.store.get("session")).toBe("old-session");
    expect(preferences.has("session")).toBe(false);
  });

  it("treats a missing or non-text plugin value as no session", async () => {
    const store = await loadStore(true, true);

    plugin.get.mockResolvedValueOnce({});
    expect(await store.get("session")).toBeNull();

    plugin.get.mockResolvedValueOnce({ value: 42 as unknown as string });
    expect(await store.get("session")).toBeNull();
  });

  it("removes the session from the plugin", async () => {
    const store = await loadStore(true, true);

    await store.set("session", "abc");
    await store.remove("session");

    expect(plugin.remove).toHaveBeenCalledWith({ key: "session" });
    expect(await store.get("session")).toBeNull();
  });

  it("keeps the person signed in when the plugin fails", async () => {
    preferences.set("session", "old-session");
    const store = await loadStore(true, true);

    plugin.get.mockRejectedValue(new Error("keystore unavailable"));
    expect(await store.get("session")).toBe("old-session");

    plugin.set.mockRejectedValue(new Error("keystore unavailable"));
    await store.set("session", "new-session");

    expect(preferences.get("session")).toBe("new-session");
  });
});
