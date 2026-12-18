import { createClient, type User } from "@supabase/supabase-js";
import { Capacitor } from "@capacitor/core";
import { sessionStorageStore } from "./secureStorage";
import { FirebaseAuthentication } from "@capacitor-firebase/authentication";
import { validateAppData } from "./restore";
import { nextRestoreEpoch } from "./dataMerge";
import { isRecentSignIn } from "./recentSignIn";
import { packLedger, unpackLedger, storedBytes } from "./cloudCodec";
import { decodeLedger, encodeLedger } from "./ledgerFormat";
import {
  SUPABASE_CONFIGURED,
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL
} from "./supabaseConfig";

/**
 * Cloud sync and sign-in through Supabase (replaces Firebase).
 *
 * Google sign-in on the phone still uses the native Google picker. Its ID token
 * is handed to Supabase. Accounts that were linked to the old Firebase account
 * keep their old id for local data (user_metadata.legacy_uid, see toAppUser).
 */

/** Same shape the screens used with Firebase, so they barely change. */
export interface AppUser {
  /**
   * The id local data on this phone is stored under. For accounts that existed
   * before the move to Supabase it stays the old Firebase id; for new accounts
   * it is the Supabase id. Cloud calls never use it (Supabase uses the session).
   */
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  emailVerified: boolean;
  metadata: { creationTime?: string; lastSignInTime?: string };
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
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

// ---------------------------------------------------------------- sign-in state

const asText = (value: unknown): string | null =>
  typeof value === "string" && value ? value : null;

function toAppUser(user: User): AppUser {
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const created = user.created_at;
  const last = user.last_sign_in_at ?? created;
  const sameMoment = Math.abs(Date.parse(last) - Date.parse(created)) < 60_000;

  return {
    uid: asText(meta.legacy_uid) ?? user.id,
    email: user.email ?? null,
    displayName: asText(meta.full_name) ?? asText(meta.name),
    photoURL: asText(meta.avatar_url) ?? asText(meta.picture),
    emailVerified: Boolean(user.email_confirmed_at),
    metadata: {
      creationTime: created,
      lastSignInTime: sameMoment ? created : last
    }
  };
}

export const auth: { currentUser: AppUser | null } = { currentUser: null };

type AuthListener = (user: AppUser | null) => void;

const listeners = new Set<AuthListener>();
let initialized = false;
let currentKey = "";
let holdEvents = false;

function publish(user: User | null): void {
  const next = user ? toAppUser(user) : null;
  const key = next ? [next.uid, next.email, next.displayName].join("|") : "";

  // Token refreshes fire often. Only tell the screens when something changed.
  if (initialized && key === currentKey) return;

  initialized = true;
  currentKey = key;
  auth.currentUser = next;
  listeners.forEach(listener => listener(next));
}

/** A new account is one created in the last 10 minutes. */
const NEW_ACCOUNT_MS = 10 * 60 * 1000;

/**
 * Asks the server to send the one-time welcome email. The server decides
 * whether to send (only once per account, only for new Google accounts), so
 * calling this on every sign-in is safe. It never blocks sign-in and never
 * shows an error. It runs on the next tick because Supabase must not be called
 * from inside its own auth listener.
 */
function requestWelcomeEmail(user: User): void {
  if (!isRecentSignIn(user.created_at, Date.now(), NEW_ACCOUNT_MS)) return;

  setTimeout(() => {
    try {
      void Promise.resolve(supabase.functions.invoke("welcome-email")).catch(
        () => undefined
      );
    } catch {
      // The welcome email is a nice extra. Never let it affect sign-in.
    }
  }, 0);
}

supabase.auth.onAuthStateChange((event, session) => {
  if (event === "SIGNED_IN" && session?.user) {
    requestWelcomeEmail(session.user);
  }

  if (holdEvents) return;
  publish(session?.user ?? null);
});

export function onAuthStateChanged(
  _auth: typeof auth,
  callback: AuthListener
): () => void {
  listeners.add(callback);
  if (initialized) callback(auth.currentUser);

  return () => {
    listeners.delete(callback);
  };
}

/** The Supabase user id of the signed-in session (not the local-data id). */
async function cloudUserId(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;

  if (!id) throw new Error("You are not signed in.");

  return id;
}

// ------------------------------------------------------------------- Google

async function pickGoogleAccount(): Promise<string> {
  const result = await FirebaseAuthentication.signInWithGoogle({
    skipNativeAuth: true,
    useCredentialManager: false
  });

  const idToken = result.credential?.idToken;

  if (!idToken) {
    throw new Error("Google sign-in did not return an ID token.");
  }

  return idToken;
}

function emailInIdToken(idToken: string): string | null {
  try {
    const part = idToken.split(".")[1] ?? "";
    const padded = part.replace(/-/g, "+").replace(/_/g, "/");
    const json = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
    const email = (JSON.parse(json) as { email?: unknown }).email;

    return typeof email === "string" ? email.toLowerCase() : null;
  } catch {
    return null;
  }
}

export async function signInWithGoogle(): Promise<void> {
  if (!SUPABASE_CONFIGURED) {
    throw new Error("Cloud sign-in is not set up yet (Supabase keys are missing).");
  }

  if (!Capacitor.isNativePlatform()) {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: window.location.origin,
        queryParams: { prompt: "select_account" }
      }
    });

    if (error) throw new Error(error.message);
    return;
  }

  const idToken = await pickGoogleAccount();

  holdEvents = true;

  try {
    const { data, error } = await supabase.auth.signInWithIdToken({
      provider: "google",
      token: idToken
    });

    if (error || !data.user) {
      throw new Error(error?.message ?? "Sign-in failed.");
    }

    publish(data.user);
  } finally {
    holdEvents = false;
  }
}

export async function logout(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      await FirebaseAuthentication.signOut();
    } catch {
      // The Supabase sign-out below is what matters.
    }
  }

  await supabase.auth.signOut();
}

// ------------------------------------------------------------ cloud ledger

/**
 * Recursively removes undefined values before sending data to the cloud.
 * Undefined object properties are omitted; undefined array entries become null.
 */
function removeUndefined(value: unknown): unknown {
  if (value === undefined) {
    return null;
  }

  if (value === null || typeof value !== "object") {
    return value;
  }

  if (value instanceof Date) {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map(item => (item === undefined ? null : removeUndefined(item)));
  }

  const cleaned: Record<string, unknown> = {};

  for (const [key, item] of Object.entries(value)) {
    if (item !== undefined) {
      cleaned[key] = removeUndefined(item);
    }
  }

  return cleaned;
}

/** Supabase stores the ledger as jsonb, so this is a safety cap, not a database limit. */
const CLOUD_LIMIT_BYTES = 20_000_000;

/**
 * Cleans a ledger, packs it (gzip + base64 when large) and checks the size
 * that will actually be stored. The limit applies after compression.
 */
async function prepareForCloud(
  data: unknown,
  options: { compress?: boolean } = {}
): Promise<{ stored: unknown; bytes: number }> {
  // Backups are always compressed (about half the space). The live ledger stays
  // plain until it is large, so it remains easy to inspect.
  const stored = await packLedger(
    encodeLedger(removeUndefined(data)),
    options.compress ? 0 : undefined
  );
  const bytes = storedBytes(stored);

  if (bytes > CLOUD_LIMIT_BYTES) {
    throw new Error(
      `Your ledger is ${Math.round(bytes / 1024)} KB after compression, over the 20 MB cloud limit. Export a backup and remove old entries.`
    );
  }

  return { stored, bytes };
}

/** A stored `data` value back into a ledger in rupees. Reads old and new data. */
async function readStoredLedger(stored: unknown): Promise<unknown> {
  return decodeLedger(await unpackLedger(stored));
}

export async function getCloudData(_userId: string) {
  const id = await cloudUserId();

  const { data, error } = await supabase
    .from("ledgers")
    .select("data, updated_at")
    .eq("user_id", id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;

  return {
    data: await readStoredLedger(data.data),
    updatedAt: data.updated_at as string
  };
}

function sameContent(stored: unknown, cloud: unknown): boolean {
  return (
    stableStringify(JSON.parse(JSON.stringify(stored))) ===
    stableStringify(JSON.parse(JSON.stringify(cloud)))
  );
}

/**
 * Reads the cloud copy and merges it with the local copy. The write only goes
 * through if nobody saved in between (a version check); otherwise it reads and
 * merges again, so a save from another device made a moment ago is merged in
 * instead of being overwritten.
 */
export async function saveCloudDataMerged<T>(
  _userId: string,
  local: T,
  merge: (local: T, cloud: unknown) => T
): Promise<{ bytes: number; merged: T }> {
  const id = await cloudUserId();

  for (let attempt = 0; attempt < 5; attempt++) {
    const { data: row, error } = await supabase
      .from("ledgers")
      .select("data, version")
      .eq("user_id", id)
      .maybeSingle();

    if (error) throw new Error(error.message);

    // If the cloud copy cannot be read, this throws and nothing is overwritten.
    const merged = row ? merge(local, await readStoredLedger(row.data)) : local;

    const { stored, bytes } = await prepareForCloud(merged);

    // Nothing new to upload: the merged copy is byte-for-byte what the cloud
    // already holds. Skip the write so the version is not bumped for no reason.
    // Keys are compared in sorted order, because Postgres jsonb does not keep
    // the order they were written in. The round trip through JSON drops
    // undefined values, as the database would.
    if (row && sameContent(stored, row.data)) {
      return { bytes, merged };
    }

    if (row) {
      const { data: updated, error: updateError } = await supabase
        .from("ledgers")
        .update({
          data: stored,
          version: Number(row.version) + 1,
          updated_at: new Date().toISOString()
        })
        .eq("user_id", id)
        .eq("version", row.version)
        .select("version");

      if (updateError) throw new Error(updateError.message);
      if (updated && updated.length > 0) return { bytes, merged };
    } else {
      const { error: insertError } = await supabase
        .from("ledgers")
        .insert({ user_id: id, data: stored });

      if (!insertError) return { bytes, merged };

      // 23505: another save created the row first. Read it and merge again.
      if (insertError.code !== "23505") throw new Error(insertError.message);
    }
  }

  throw new Error("Cloud sync is busy right now. Please try again.");
}

/**
 * Replaces the cloud ledger with `stored`, whatever is there now. The write is
 * version-checked, so two saves at once cannot overwrite each other unseen.
 */
async function writeLedger(id: string, stored: unknown): Promise<void> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const { data: row, error } = await supabase
      .from("ledgers")
      .select("version")
      .eq("user_id", id)
      .maybeSingle();

    if (error) throw new Error(error.message);

    if (row) {
      const { data: updated, error: updateError } = await supabase
        .from("ledgers")
        .update({
          data: stored,
          version: Number(row.version) + 1,
          updated_at: new Date().toISOString()
        })
        .eq("user_id", id)
        .eq("version", row.version)
        .select("version");

      if (updateError) throw new Error(updateError.message);
      if (updated && updated.length > 0) return;
    } else {
      const { error: insertError } = await supabase
        .from("ledgers")
        .insert({ user_id: id, data: stored });

      if (!insertError) return;

      // 23505: another save created the row first. Try again.
      if (insertError.code !== "23505") throw new Error(insertError.message);
    }
  }

  throw new Error("Cloud sync is busy right now. Please try again.");
}

// ------------------------------------------------------------ cloud backups

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value) ?? "null";
  }

  if (Array.isArray(value)) {
    return "[" + value.map(stableStringify).join(",") + "]";
  }

  const record = value as Record<string, unknown>;

  return (
    "{" +
    Object.keys(record)
      .sort()
      .map(key => JSON.stringify(key) + ":" + stableStringify(record[key]))
      .join(",") +
    "}"
  );
}

/**
 * How many backups are kept is decided by the database (trigger
 * ledger_backups_trim in migration 0002): the newest 5 of each kind. The copy
 * taken just before a restore has its own kind (migration 0004), so repeated
 * restores cannot push out the person's own manual backups.
 */

/** An automatic backup is taken at most this often, counted from the database. */
const AUTO_BACKUP_MIN_AGE_MS = 12 * 60 * 60 * 1000;

async function insertBackup(stored: unknown, kind: string) {
  const { error } = await supabase.from("ledger_backups").insert({ data: stored, kind });

  return error;
}

export async function createCloudBackup(
  _userId: string,
  data: unknown,
  kind: "manual" | "pre_restore" = "manual"
) {
  await cloudUserId();
  const { stored } = await prepareForCloud(data, { compress: true });

  let error = await insertBackup(stored, kind);

  // 23514: the database does not know the "pre_restore" kind yet (migration
  // 0004 not run). Save it as a manual backup instead of blocking the restore.
  if (error && kind === "pre_restore" && error.code === "23514") {
    error = await insertBackup(stored, "manual");
  }

  if (error) throw new Error(error.message);
}

async function runAutomaticCloudBackup(data: unknown) {
  const id = await cloudUserId();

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
    .insert({ data: stored, kind: "automatic" });

  if (insertError) throw new Error(insertError.message);

  return true;
}

let automaticBackupQueue: Promise<unknown> = Promise.resolve();

export function createAutomaticCloudBackup(
  _userId: string,
  data: unknown
): Promise<boolean> {
  const run = automaticBackupQueue
    .catch(() => undefined)
    .then(() => runAutomaticCloudBackup(data));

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
export async function getCloudBackups(_userId: string): Promise<CloudBackupInfo[]> {
  const id = await cloudUserId();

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
  _userId: string,
  backupId: string
): Promise<unknown> {
  const id = await cloudUserId();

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

export async function restoreCloudBackup(_userId: string, backupId: string) {
  const id = await cloudUserId();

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

  let currentEpoch: number | undefined;

  if (current && current.data) {
    const currentLedger = await readStoredLedger(current.data);

    currentEpoch = (currentLedger as { restoreEpoch?: number } | null)?.restoreEpoch;

    await createCloudBackup(id, currentLedger, "pre_restore");
  }

  // Never lower than a restore already in the cloud, even on a slow clock.
  const restoredData = {
    ...backupData,
    restoreEpoch: nextRestoreEpoch([currentEpoch, backupData.restoreEpoch])
  };

  const { stored } = await prepareForCloud(restoredData);

  await writeLedger(id, stored);

  return restoredData;
}

// ---------------------------------------------------------- delete account

/**
 * Asks the person to pick their Google account again. Deleting an account is
 * sensitive, so we always confirm it is really them. Returns the Google token
 * (used to remove the old Firebase copy too), or null on the web where the
 * native picker does not exist.
 */
async function reauthenticateWithGoogle(): Promise<string | null> {
  const user = auth.currentUser;

  if (!user) throw new Error("You are not signed in.");

  if (!Capacitor.isNativePlatform()) {
    // The web has no native account picker. Instead the sign-in must be recent,
    // so a session left open on a shared browser cannot delete the account.
    const { data } = await supabase.auth.getSession();

    if (!isRecentSignIn(data.session?.user.last_sign_in_at, Date.now())) {
      throw new Error(
        "For your safety, sign out, sign in again, then delete your account within 10 minutes."
      );
    }

    return null;
  }

  const idToken = await pickGoogleAccount();
  const chosen = emailInIdToken(idToken);

  if (!chosen || chosen !== (user.email ?? "").toLowerCase()) {
    throw new Error("Please choose the same Google account you are signed in with.");
  }

  return idToken;
}

/**
 * Permanently deletes this account's cloud data (ledger, backups) and the
 * sign-in account itself. Returns
 * the id local data is stored under so the caller can wipe it from this device.
 *
 * Re-confirming the Google account comes first, so a cancelled sign-in leaves
 * everything untouched.
 */
export async function deleteAccountAndCloudData(): Promise<string> {
  const user = auth.currentUser;

  if (!user) throw new Error("You are not signed in.");

  const localId = user.uid;
  await reauthenticateWithGoogle();

  const { error } = await supabase.rpc("delete_my_account");

  if (error) throw new Error(error.message);

  if (Capacitor.isNativePlatform()) {
    try {
      await FirebaseAuthentication.signOut();
    } catch {
      // The account is already gone; a failed native sign-out is harmless.
    }
  }

  try {
    await supabase.auth.signOut({ scope: "local" });
  } catch {
    // The session is already invalid.
  }

  return localId;
}
