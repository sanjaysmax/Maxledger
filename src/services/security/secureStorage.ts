import { Capacitor, registerPlugin } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";
import { createMigratingStore, type KeyValueStore } from "../data/migratingStore";

/**
 * Native plugin (native/android/SecureStorePlugin.java). It keeps values
 * encrypted with a key held in the Android Keystore.
 */
interface SecureStorePlugin {
  get(options: { key: string }): Promise<{ value?: string }>;
  set(options: { key: string; value: string }): Promise<void>;
  remove(options: { key: string }): Promise<void>;
}

let plugin: SecureStorePlugin | undefined;

/** Registered on first use, so loading this file does nothing off the phone. */
function secureStore(): SecureStorePlugin {
  plugin ??= registerPlugin<SecureStorePlugin>("SecureStore");

  return plugin;
}

const preferencesStore: KeyValueStore = {
  async get(key) {
    return (await Preferences.get({ key })).value;
  },
  async set(key, value) {
    await Preferences.set({ key, value });
  },
  async remove(key) {
    await Preferences.remove({ key });
  }
};

const keystoreStore: KeyValueStore = {
  async get(key) {
    const { value } = await secureStore().get({ key });

    return typeof value === "string" ? value : null;
  },
  async set(key, value) {
    await secureStore().set({ key, value });
  },
  async remove(key) {
    await secureStore().remove({ key });
  }
};

/**
 * Where the sign-in session is kept. On the phone it is encrypted with an
 * Android Keystore key, and a session saved by an older version is moved
 * across on first use. On the web, or if the plugin is missing, it stays in
 * Preferences as before.
 */
export const sessionStorageStore: KeyValueStore =
  Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("SecureStore")
    ? createMigratingStore(keystoreStore, preferencesStore)
    : preferencesStore;
