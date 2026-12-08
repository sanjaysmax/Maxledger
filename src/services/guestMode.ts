import { Preferences } from "@capacitor/preferences";

/**
 * Guest mode: use MaxLedger without signing in. The ledger is kept on this
 * device only (the storage layer already does that when nobody is signed in),
 * so there is no cloud sync, cloud backup or feedback sending until the person
 * signs in with Google.
 */
const KEY = "maxledger_guest_mode";

type Listener = (on: boolean) => void;

const listeners = new Set<Listener>();

export async function readGuestMode(): Promise<boolean> {
  try {
    const { value } = await Preferences.get({ key: KEY });
    return value === "1";
  } catch {
    return false;
  }
}

export async function setGuestMode(on: boolean): Promise<void> {
  try {
    if (on) await Preferences.set({ key: KEY, value: "1" });
    else await Preferences.remove({ key: KEY });
  } catch {
    // The screen still switches for this session if storage is unavailable.
  }

  listeners.forEach(listener => listener(on));
}

export function onGuestModeChange(listener: Listener): () => void {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}
