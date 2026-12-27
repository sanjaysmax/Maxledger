import { createClient } from "@supabase/supabase-js";
import { Capacitor } from "@capacitor/core";
import { sessionStorageStore } from "../security/secureStorage";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./supabaseConfig";
import { timeoutFetch } from "./timeoutFetch";

/** The one Supabase connection. Everything that talks to the cloud uses it. */
export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  global: { fetch: timeoutFetch },
  auth: {
    storage: {
      getItem: key => sessionStorageStore.get(key),
      setItem: (key, value) => sessionStorageStore.set(key, value),
      removeItem: key => sessionStorageStore.remove(key)
    },
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: !Capacitor.isNativePlatform()
  }
});
