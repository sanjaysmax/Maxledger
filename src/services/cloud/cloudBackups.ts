import type { AppData } from "../../types";
import { validateAppData } from "../data/restore";
import {
  isValidData,
  mergeData,
  nextRestoreEpoch,
  restoreLoser
} from "../data/dataMerge";
import { hasUserData } from "../data/restoreSafety";
import { unpackLedger } from "./cloudCodec";
import { encodeLedger } from "../data/ledgerFormat";
import { supabase } from "./supabaseClient";
import { cloudUserId } from "./cloudAuth";
import { writeLedger } from "./cloudLedger";
import {
  prepareForCloud,
  readStoredLedger,
  removeUndefined,
  stableStringify
} from "./cloudStored";

/** Cloud backups: taking them, listing them and restoring one. */

/**
 * How many backups are kept is decided by the database (trigger
 * ledger_backups_trim in migration 0002): the newest 5 of each kind. The copy
 * taken just before a restore has its own kind (migration 0004), so repeated
 * restores cannot push out the person's own manual backups.
 */

/** An automatic backup is taken at most this often, counted from the database. */
const AUTO_BACKUP_MIN_AGE_MS = 12 * 60 * 60 * 1000;

// The owner is named, so row security rejects the row if the session has moved
// to another account since it was checked.
async function insertBackup(id: string, stored: unknown, kind: string) {
  const { error } = await supabase
    .from("ledger_backups")
    .insert({ user_id: id, data: stored, kind });

  return error;
}

export async function createCloudBackup(
  userId: string,
  data: unknown,
  kind: "manual" | "pre_restore" = "manual"
) {
  const id = await cloudUserId(userId);
  const { stored } = await prepareForCloud(data, { compress: true });

  let error = await insertBackup(id, stored, kind);

  // 23514: the database does not know the "pre_restore" kind yet (migration
  // 0004 not run). Save it as a manual backup instead of blocking the restore.
  if (error && kind === "pre_restore" && error.code === "23514") {
    error = await insertBackup(id, stored, "manual");
  }

  if (error) throw new Error(error.message);
}

async function runAutomaticCloudBackup(userId: string, data: unknown) {
  const id = await cloudUserId(userId);

  // The time of the last automatic backup comes from the database, not from
  // memory, so closing and reopening the app cannot use up all the backups
  // within a few hours.
  const { data: newestAutomatic, error: ageError } = await supabase
    .from("ledger_backups")
    .select("created_at")
    .eq("user_id", id)
    .eq("kind", "automatic")
    .order("created_at", { ascending: false })
    .limit(1);

  if (ageError) throw new Error(ageError.message);

  if (newestAutomatic && newestAutomatic.length > 0) {
    const taken = Date.parse(String(newestAutomatic[0].created_at));
    const age = Date.now() - taken;

    // A phone clock set behind the server gives a negative age: take the
    // backup then, which is the safe side.
    if (!Number.isNaN(taken) && age >= 0 && age < AUTO_BACKUP_MIN_AGE_MS) {
      return false;
    }
  }

  const { data: latest, error } = await supabase
    .from("ledger_backups")
    .select("data")
    .eq("user_id", id)
    .order("created_at", { ascending: false })
    .limit(1);

  if (error) throw new Error(error.message);

  if (latest && latest.length > 0) {
    try {
      // Both sides in the stored (paise) form, so rounding cannot cause a mismatch.
      const latestData = await unpackLedger(latest[0].data);

      if (
        stableStringify(encodeLedger(removeUndefined(data))) ===
        stableStringify(latestData)
      ) {
        return false;
      }
    } catch {
      // The latest backup cannot be read, so it cannot be compared.
      // Take a fresh backup instead.
    }
  }

  const { stored } = await prepareForCloud(data, { compress: true });

  const { error: insertError } = await supabase
    .from("ledger_backups")
    .insert({ user_id: id, data: stored, kind: "automatic" });

  if (insertError) throw new Error(insertError.message);

  return true;
}

let automaticBackupQueue: Promise<unknown> = Promise.resolve();

export function createAutomaticCloudBackup(
  userId: string,
  data: unknown
): Promise<boolean> {
  const run = automaticBackupQueue
    .catch(() => undefined)
    .then(() => runAutomaticCloudBackup(userId, data));

  automaticBackupQueue = run;

  return run;
}

const createdMillis = (value: unknown): number => {
  const millis = typeof value === "string" ? Date.parse(value) : NaN;
  return Number.isNaN(millis) ? 0 : millis;
};

export interface CloudBackupInfo {
  id: string;
  createdAt: string;
  kind: "automatic" | "manual" | "pre_restore";
}

function backupKind(value: unknown): CloudBackupInfo["kind"] {
  return value === "automatic" || value === "pre_restore" ? value : "manual";
}

/**
 * The list of restore points: only the id, the time and the kind. The ledgers
 * themselves are not downloaded or unpacked here, so a long list of large
 * backups cannot use up the phone's memory on the screen needed for recovery.
 * Use getCloudBackupData for the one backup the person picks.
 */
export async function getCloudBackups(userId: string): Promise<CloudBackupInfo[]> {
  const id = await cloudUserId(userId);

  const { data, error } = await supabase
    .from("ledger_backups")
    .select("id, created_at, kind")
    .eq("user_id", id)
    .order("created_at", { ascending: false })
    .limit(30);

  if (error) throw new Error(error.message);

  return (data ?? [])
    .map(item => ({
      id: item.id as string,
      createdAt: item.created_at as string,
      kind: backupKind(item.kind)
    }))
    .sort((a, b) => createdMillis(b.createdAt) - createdMillis(a.createdAt));
}

/** One backup's ledger, unpacked, so it can be previewed before restoring. */
export async function getCloudBackupData(
  userId: string,
  backupId: string
): Promise<unknown> {
  const id = await cloudUserId(userId);

  const { data: backup, error } = await supabase
    .from("ledger_backups")
    .select("data")
    .eq("id", backupId)
    .eq("user_id", id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!backup) throw new Error("Backup not found.");
  if (!backup.data) throw new Error("Backup data is empty.");

  return readStoredLedger(backup.data);
}

/**
 * What a restore is about to replace: the phone's data, which may hold changes
 * not yet uploaded, together with the live cloud ledger. They are saved as one
 * merged copy. If they cannot be merged without dropping one side, both are
 * saved as they are.
 */
function safetyCopies(phone: AppData, cloud: unknown): unknown[] {
  if (cloud === undefined) return hasUserData(phone) ? [phone] : [];

  if (isValidData(cloud) && !restoreLoser(phone, cloud)) {
    try {
      return [mergeData(phone, cloud)];
    } catch (error) {
      // A damaged cloud ledger must not block the restore that would repair it.
      console.warn("Could not merge for the safety copy:", error);
    }
  }

  return [cloud, phone];
}

export async function restoreCloudBackup(
  userId: string,
  backupId: string,
  phoneData: AppData
) {
  const id = await cloudUserId(userId);

  const { data: backup, error } = await supabase
    .from("ledger_backups")
    .select("data")
    .eq("id", backupId)
    .eq("user_id", id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!backup) throw new Error("Backup not found.");
  if (!backup.data) throw new Error("Backup data is empty.");

  const rawBackupData = await readStoredLedger(backup.data);

  // Check every record BEFORE anything is overwritten. A damaged snapshot
  // throws here and the current cloud data is left untouched.
  const backupData = validateAppData(rawBackupData).data;

  const { data: current, error: currentError } = await supabase
    .from("ledgers")
    .select("data")
    .eq("user_id", id)
    .maybeSingle();

  if (currentError) throw new Error(currentError.message);

  const currentLedger =
    current && current.data ? await readStoredLedger(current.data) : undefined;

  const currentEpoch = (currentLedger as { restoreEpoch?: number } | null | undefined)
    ?.restoreEpoch;

  for (const copy of safetyCopies(phoneData, currentLedger)) {
    await createCloudBackup(userId, copy, "pre_restore");
  }

  // Never lower than a restore already in the cloud, even on a slow clock.
  const restoredData = {
    ...backupData,
    restoreEpoch: nextRestoreEpoch([
      currentEpoch,
      phoneData.restoreEpoch,
      backupData.restoreEpoch
    ])
  };

  const { stored } = await prepareForCloud(restoredData);

  await writeLedger(id, stored);

  return restoredData;
}
