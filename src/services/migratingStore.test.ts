import { describe, expect, it } from "vitest";
import { createMigratingStore, type KeyValueStore } from "./migratingStore";

function memory(failOn: Array<"get" | "set" | "remove"> = []) {
  const map = new Map<string, string>();
  const fail = (op: "get" | "set" | "remove") => {
    if (failOn.includes(op)) throw new Error(`${op} failed`);
  };
  const store: KeyValueStore = {
    async get(key) {
      fail("get");
      return map.get(key) ?? null;
    },
    async set(key, value) {
      fail("set");
      map.set(key, value);
    },
    async remove(key) {
      fail("remove");
      map.delete(key);
    }
  };

  return { store, map };
}

describe("createMigratingStore", () => {
  it("reads a value that is already in the secure store", async () => {
    const secure = memory();
    const legacy = memory();
    secure.map.set("k", "new");
    legacy.map.set("k", "old");

    expect(await createMigratingStore(secure.store, legacy.store).get("k")).toBe("new");
    expect(legacy.map.get("k")).toBe("old");
  });

  it("returns null when neither store has the key", async () => {
    const store = createMigratingStore(memory().store, memory().store);

    expect(await store.get("k")).toBeNull();
  });

  it("moves an old value to the secure store, then removes the old copy", async () => {
    const secure = memory();
    const legacy = memory();
    legacy.map.set("k", "session");

    const value = await createMigratingStore(secure.store, legacy.store).get("k");

    expect(value).toBe("session");
    expect(secure.map.get("k")).toBe("session");
    expect(legacy.map.has("k")).toBe(false);
  });

  it("keeps the old copy when the secure save fails", async () => {
    const secure = memory(["set"]);
    const legacy = memory();
    legacy.map.set("k", "session");

    const value = await createMigratingStore(secure.store, legacy.store).get("k");

    expect(value).toBe("session");
    expect(legacy.map.get("k")).toBe("session");
  });

  it("keeps the old copy when the secure copy does not read back equal", async () => {
    const secure = memory();
    const legacy = memory();
    legacy.map.set("k", "session");
    const wrong: KeyValueStore = {
      ...secure.store,
      async set(key) {
        secure.map.set(key, "different");
      }
    };

    await createMigratingStore(wrong, legacy.store).get("k");

    expect(legacy.map.get("k")).toBe("session");
  });

  it("uses the old copy, unmoved, when the secure store cannot be read", async () => {
    const secure = memory(["get"]);
    const legacy = memory();
    legacy.map.set("k", "session");

    const value = await createMigratingStore(secure.store, legacy.store).get("k");

    expect(value).toBe("session");
    expect(legacy.map.get("k")).toBe("session");
  });

  it("saves to the secure store and clears any old copy", async () => {
    const secure = memory();
    const legacy = memory();
    legacy.map.set("k", "old");

    await createMigratingStore(secure.store, legacy.store).set("k", "fresh");

    expect(secure.map.get("k")).toBe("fresh");
    expect(legacy.map.has("k")).toBe(false);
  });

  it("falls back to the old place when the secure save fails", async () => {
    const secure = memory(["set"]);
    const legacy = memory();

    await createMigratingStore(secure.store, legacy.store).set("k", "fresh");

    expect(legacy.map.get("k")).toBe("fresh");
  });

  it("still saves when clearing the old copy fails", async () => {
    const secure = memory();
    const legacy = memory(["remove"]);

    await createMigratingStore(secure.store, legacy.store).set("k", "fresh");

    expect(secure.map.get("k")).toBe("fresh");
  });

  it("removes from both stores", async () => {
    const secure = memory();
    const legacy = memory();
    secure.map.set("k", "a");
    legacy.map.set("k", "b");

    await createMigratingStore(secure.store, legacy.store).remove("k");

    expect(secure.map.has("k")).toBe(false);
    expect(legacy.map.has("k")).toBe(false);
  });

  it("still clears the other store, then reports, when one remove fails", async () => {
    const secure = memory(["remove"]);
    const legacy = memory();
    legacy.map.set("k", "b");

    await expect(
      createMigratingStore(secure.store, legacy.store).remove("k")
    ).rejects.toThrow("remove failed");
    expect(legacy.map.has("k")).toBe(false);
  });
});
