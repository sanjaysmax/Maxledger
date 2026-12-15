import { Capacitor, registerPlugin } from "@capacitor/core";

/**
 * Native plugin (native/android/SecureClockPlugin.java) that returns Android's
 * elapsedRealtime: milliseconds since the phone started, counting through
 * sleep. Unlike Date.now() it does not change when someone sets the phone date,
 * so the wrong-PIN wait cannot be skipped by moving the date forward.
 */
interface SecureClockPlugin {
  elapsed(): Promise<{ ms: number }>;
}

const SecureClock = registerPlugin<SecureClockPlugin>("SecureClock");

/** The native timer in milliseconds, or null when it is not available (web, or a failed call). */
export async function monotonicNowMs(): Promise<number | null> {
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable("SecureClock")) {
    return null;
  }

  try {
    const { ms } = await SecureClock.elapsed();
    return Number.isFinite(ms) && ms >= 0 ? ms : null;
  } catch {
    return null;
  }
}
