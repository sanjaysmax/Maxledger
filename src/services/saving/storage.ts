import { Preferences } from "@capacitor/preferences";
import type { AppData } from "../../types";
import { showToast } from "../ui/toast";
import { decodeLedger, encodeLedger } from "../data/ledgerFormat";
import {
  DEFAULT_CATEGORIES,
  isValidData,
  mergeData,
  mergeWithCloud,
  migrateData,
  restoreLoser
} from "../data/dataMerge";
import { hasUserData } from "../data/restoreSafety";

import {
  auth,
  getCloudData,
  saveCloudDataMerged,
  createAutomaticCloudBackup,
  createCloudBackup
} from "../cloud/supabase";

const CLOUD_SIZE_WARNING_BYTES = 16_000_000;
const AUTO_BACKUP_MIN_INTERVAL_MS = 15 * 60 * 1000;

let saveQueue: Promise<unknown> = Promise.resolve();
let saveSequence = 0;
let lastAutoBackupAt = 0;

const EMPTY_DATA: AppData = {
  transactions: [],
  pendingPayments: [],
  categories: DEFAULT_CATEGORIES,
  accounts: [],
  budgets: [],
  teamMembers: [],
  cashDistributions: [],
  deletedTransactionIds: []
};

/**
 * Amounts are stored as whole paise under the v2 key. The v1 key holds the old
 * rupee copy. It is read once to move the data across and is never changed, so
 * an older app version on this phone keeps reading its own copy.
 */
function getStorageKey(uid: string | null): string {
  return `maxledger_data_v2_${uid ?? "guest"}`;
}

function getLegacyStorageKey(uid: string | null): string {
  return `maxledger_data_v1_${uid ?? "guest"}`;
}

const currentUid = (): string | null => auth.currentUser?.uid ?? null;

/**
 * The account the ledger in memory was loaded for (null is the guest). A save
 * belongs to this account even if another one has signed in since.
 */
let ledgerOwner: string | null | undefined;

const ownerUid = (): string | null =>
  ledgerOwner === undefined ? currentUid() : ledgerOwner;

type ReadResult =
  { status: "ok"; data: AppData } | { status: "missing" } | { status: "unreadable" };

/**
 * Thrown when the current ledger is stored on this device but cannot be read.
 * The old copy must not be used instead, because saving it would overwrite
 * the newer ledger that is still stored.
 */
export class LocalDataUnreadableError extends Error {
  constructor() {
    super(
      "Your saved ledger is on this device but could not be read. It has not been changed."
    );
    this.name = "LocalDataUnreadableError";
  }
}

function tryDecode(raw: string): AppData | null {
  try {
    const parsed = decodeLedger(JSON.parse(raw));

    return isValidData(parsed) ? migrateData(parsed) : null;
  } catch (error) {
    console.error("Unable to read stored data:", error);

    return null;
  }
}

async function readFromKey(key: string): Promise<ReadResult> {
  let failed = false;

  try {
    const result = await Preferences.get({ key });

    if (result.value) {
      const data = tryDecode(result.value);

      // A damaged main copy stops here: any second copy is older.
      return data ? { status: "ok", data } : { status: "unreadable" };
    }
  } catch (error) {
    failed = true;
    console.warn("Capacitor storage unavailable:", error);
  }

  try {
    const saved = localStorage.getItem(key);

    if (saved) {
      const data = tryDecode(saved);

      return data ? { status: "ok", data } : { status: "unreadable" };
    }
  } catch (error) {
    console.error("Unable to load local data:", error);
  }

  // "missing" is only certain when the main storage answered.
  return failed ? { status: "unreadable" } : { status: "missing" };
}

/**
 * The stored ledger exactly as saved, unchecked. Used to rescue data when the
 * app cannot display it.
 */
export async function readRawLocalData(): Promise<string | null> {
  const uid = currentUid();

  // The old copy is the one to rescue when there is no current one.
  return (
    (await readRawFromKey(getStorageKey(uid))) ??
    (await readRawFromKey(getLegacyStorageKey(uid)))
  );
}

async function readRawFromKey(key: string): Promise<string | null> {
  try {
    const result = await Preferences.get({ key });

    if (result.value) return result.value;
  } catch (error) {
    console.warn("Capacitor storage unavailable:", error);
  }

  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

async function readLocalData(uid: string | null): Promise<AppData> {
  const account = await readFromKey(getStorageKey(uid));

  if (account.status === "ok") return account.data;

  // A current ledger is stored but cannot be read. Do not fall back to the old
  // copy: it would be saved over the newer ledger. Stop so the data can be
  // rescued first.
  if (account.status === "unreadable") throw new LocalDataUnreadableError();

  // First run after the paise change (nothing stored under the new key): move
  // the old rupee copy across. The old copy is left where it is.
  const legacy = await readFromKey(getLegacyStorageKey(uid));

  if (legacy.status === "unreadable") throw new LocalDataUnreadableError();

  if (legacy.status === "ok") {
    const legacyData = legacy.data;

    try {
      await writeLocalData(legacyData, uid);
    } catch (error) {
      console.warn("Could not copy data to the new format yet:", error);
    }

    return legacyData;
  }

  return {
    ...EMPTY_DATA,
    categories: [...DEFAULT_CATEGORIES],
    teamMembers: [],
    cashDistributions: [],
    deletedTransactionIds: []
  };
}

async function writeLocalData(data: AppData, uid: string | null): Promise<void> {
  const key = getStorageKey(uid);
  const serialized = JSON.stringify(encodeLedger(migrateData(data)));

  try {
    await Preferences.set({ key, value: serialized });

    // A second copy left from an earlier failed save is now out of date. It
    // must not be read if the main storage cannot be reached later.
    try {
      localStorage.removeItem(key);
    } catch {
      // No second storage here, so there is nothing stale to remove.
    }

    return;
  } catch (error) {
    console.warn("Capacitor storage unavailable:", error);
  }

  try {
    localStorage.setItem(key, serialized);
  } catch (error) {
    throw new Error("Unable to save MaxLedger data: " + String(error));
  }

  // Reads try Preferences first. If an older value is still there, the next
  // launch would read it and ignore this newer copy, so clear it.
  try {
    await Preferences.remove({ key });
  } catch {
    // Preferences is unavailable. Nothing stale can be read from it either.
  }
}

export async function loadData(): Promise<AppData> {
  // Read once, before any waiting: everything below belongs to this account.
  const uid = currentUid();
  ledgerOwner = uid;

  const localData = await readLocalData(uid);

  if (!uid) return localData;

  try {
    const cloudRecord = await getCloudData(uid);

    if (!cloudRecord) {
      // No cloud copy yet. The merged save creates it, and merges instead of
      // overwriting if another phone creates it at the same moment.
      const first = await saveCloudDataMerged(uid, localData, mergeWithCloud);

      if (currentUid() === uid) await writeLocalData(first.merged, uid);

      return first.merged;
    }

    const cloudPayload = cloudRecord.data;

    if (!isValidData(cloudPayload)) {
      console.warn("Cloud data format was not recognised. Keeping local data.");
      return localData;
    }

    const lost = restoreLoser(localData, cloudPayload);
    const merged = mergeData(localData, cloudPayload);

    const result = await saveCloudDataMerged(uid, merged, mergeWithCloud);

    if (currentUid() === uid) await writeLocalData(result.merged, uid);
    await keepLosingSide(uid, lost);

    return result.merged;
  } catch (error) {
    console.warn("Cloud sync unavailable. Using local data:", error);
    return localData;
  }
}

export interface SaveOptions {
  /**
   * Save on this device only and skip the cloud. Used during the few seconds
   * an "Undo" is on screen, so a delete that is undone never reaches the
   * cloud (and other devices) at all.
   */
  localOnly?: boolean;
  /**
   * Skip the device write because the caller has just written this same data
   * with `localOnly`. Lets a delayed cloud save run without writing the whole
   * ledger to the device a second time, and without risk of writing an older
   * copy over a newer one.
   */
  skipLocalWrite?: boolean;
}

/** True when a cloud account is signed in, so a save can reach the cloud. */
export function hasCloudAccount(): boolean {
  return Boolean(auth.currentUser);
}

/**
 * Stores the current ledger as a cloud backup, so a restore from a file can be
 * undone. Throws when it cannot be saved (offline, signed out).
 */
export async function saveCloudSafetyCopy(data: AppData): Promise<void> {
  const uid = ownerUid();

  if (!uid || uid !== currentUid()) {
    throw new Error("No cloud account is signed in.");
  }

  await createCloudBackup(uid, data, "pre_restore");
}

/**
 * A restore marker threw one side of a merge away. Keep that side as a backup,
 * so edits saved on only one phone can still be brought back. It never stops
 * the sync: a failed copy is only logged.
 */
async function keepLosingSide(uid: string, lost: AppData | undefined): Promise<void> {
  if (!lost || !hasUserData(lost)) return;

  try {
    await createCloudBackup(uid, lost, "pre_restore");
  } catch (error) {
    console.warn("Could not keep a copy of the replaced data:", error);
  }
}

/** mergeWithCloud that also remembers the copy a restore marker discarded. */
function mergeRememberingLoser(sink: { lost?: AppData }) {
  return (local: AppData, cloud: unknown): AppData => {
    sink.lost = isValidData(cloud) ? restoreLoser(local, cloud) : undefined;

    return mergeWithCloud(local, cloud);
  };
}

export interface SaveResult {
  status: "synced" | "local-only";
  /**
   * Set only when the cloud copy held changes from another phone and no newer
   * edit has been saved here since. The caller shows it on screen, so that
   * checks such as "how much is still owed" use up-to-date records.
   */
  merged?: AppData;
}

export async function saveData(
  data: AppData,
  options: SaveOptions = {}
): Promise<"synced" | "local-only"> {
  return (await saveDataMerged(data, options)).status;
}

export async function saveDataMerged(
  data: AppData,
  options: SaveOptions = {}
): Promise<SaveResult> {
  const safeData = migrateData(data);
  // Taken before any waiting, so a sign-out or switch cannot redirect this save.
  const uid = ownerUid();

  // Every save takes a number, including device-only ones. A cloud save that
  // finishes after a newer edit was saved must not write its merged copy back
  // over that edit (see the check below).
  const sequence = ++saveSequence;

  if (!options.skipLocalWrite) await writeLocalData(safeData, uid);

  if (!uid || options.localOnly || currentUid() !== uid) {
    return { status: "local-only" };
  }

  try {
    const sink: { lost?: AppData } = {};
    const run = saveQueue
      .catch(() => undefined)
      .then(() =>
        // The account may have changed while earlier saves were running.
        currentUid() === uid
          ? saveCloudDataMerged(uid, safeData, mergeRememberingLoser(sink))
          : null
      );

    saveQueue = run;

    const uploaded = await run;

    if (!uploaded) return { status: "local-only" };

    const { bytes, merged } = uploaded;

    await keepLosingSide(uid, sink.lost);

    // Signed out or switched while uploading: the cloud has the data, and
    // nothing more may be written or shown.
    if (currentUid() !== uid) return { status: "synced" };

    // Keep changes merged in from other devices, unless a newer
    // edit has already been saved on this device.
    let mergedForScreen: AppData | undefined;

    if (
      sequence === saveSequence &&
      JSON.stringify(merged) !== JSON.stringify(safeData)
    ) {
      await writeLocalData(merged, uid);
      mergedForScreen = merged;
    }

    if (bytes > CLOUD_SIZE_WARNING_BYTES) {
      showToast(
        `Your ledger is ${Math.round(bytes / 1024)} KB after compression. Cloud sync stops at about 20000 KB, so export a backup and remove old entries soon.`,
        9000
      );
    }

    if (Date.now() - lastAutoBackupAt >= AUTO_BACKUP_MIN_INTERVAL_MS) {
      lastAutoBackupAt = Date.now();

      try {
        await createAutomaticCloudBackup(uid, merged);
      } catch (backupError) {
        console.error("Automatic backup failed:", backupError);
      }
    }

    return { status: "synced", merged: mergedForScreen };
  } catch (error) {
    console.error("Cloud save failed:", error);

    const message = error instanceof Error ? error.message : String(error);

    throw new Error("Local data is safe, but cloud sync failed: " + message);
  }
}
