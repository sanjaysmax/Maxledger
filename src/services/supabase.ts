/**
 * Cloud sync and sign-in through Supabase (replaces Firebase).
 *
 * The rest of the app imports from this file only. The work is in:
 *   supabaseClient  the connection
 *   cloudAuth       sign-in and sign-out
 *   cloudLedger     the live ledger
 *   cloudBackups    backups and restore
 *   cloudAccount    account deletion
 */
export { supabase } from "./supabaseClient";
export { auth, onAuthStateChanged, signInWithGoogle, logout } from "./cloudAuth";
export type { AppUser } from "./cloudAuth";
export { getCloudData, saveCloudDataMerged } from "./cloudLedger";
export {
  createCloudBackup,
  createAutomaticCloudBackup,
  getCloudBackups,
  getCloudBackupData,
  restoreCloudBackup
} from "./cloudBackups";
export type { CloudBackupInfo } from "./cloudBackups";
export { deleteAccountAndCloudData } from "./cloudAccount";
