/** A small async key/value store. */
export interface KeyValueStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

/**
 * Stores values in `secure`, and moves anything an older version left in
 * `legacy` across the first time it is read. Nothing is lost on the way:
 * the old copy is removed only after the secure copy was saved and read back
 * equal. If the secure store fails, the old copy is left alone and still
 * used, so a person is never signed out because of a storage problem.
 */
export function createMigratingStore(
  secure: KeyValueStore,
  legacy: KeyValueStore
): KeyValueStore {
  return {
    async get(key) {
      try {
        const value = await secure.get(key);

        if (value !== null) return value;
      } catch {
        // Unreadable: fall back to the old copy below, without moving it.
        return legacy.get(key);
      }

      const old = await legacy.get(key);

      if (old === null) return null;

      try {
        await secure.set(key, old);

        if ((await secure.get(key)) === old) await legacy.remove(key);
      } catch {
        // Keep the old copy; moving is tried again on the next read.
      }

      return old;
    },

    async set(key, value) {
      try {
        await secure.set(key, value);
      } catch {
        // Better a working session than none: keep it in the old place.
        await legacy.set(key, value);

        return;
      }

      try {
        await legacy.remove(key);
      } catch {
        // An old copy may stay behind; the next read moves or ignores it.
      }
    },

    async remove(key) {
      const results = await Promise.allSettled([secure.remove(key), legacy.remove(key)]);
      const failed = results.find(result => result.status === "rejected");

      if (failed && failed.status === "rejected") throw failed.reason;
    }
  };
}
