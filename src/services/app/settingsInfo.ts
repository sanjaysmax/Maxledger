/** Plain-language summaries shown on the Settings screen. */

export type BackupAgeTone = "good" | "warn" | "none";

export interface BackupAge {
  text: string;
  tone: BackupAgeTone;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Describes how long ago the last manual backup (file or cloud) was saved.
 * `warnAfterDays` is the age at which it should be flagged as too old.
 */
export function describeLastBackup(
  lastAt: number | null,
  now: number,
  warnAfterDays = 30
): BackupAge {
  if (lastAt === null || !Number.isFinite(lastAt)) {
    return { text: "No manual backup saved yet", tone: "none" };
  }

  const days = Math.max(0, Math.floor((now - lastAt) / DAY_MS));

  let text = `Saved ${days} days ago`;

  if (days === 0) text = "Saved today";
  else if (days === 1) text = "Saved yesterday";

  return { text, tone: days >= warnAfterDays ? "warn" : "good" };
}

export type CloudStatus = "guest" | "checking" | "protected" | "unknown" | "none";

/**
 * What the Backup card may claim about the cloud. A known backup stays
 * "protected" even if a later refresh fails; a failed load is never "none".
 */
export function describeCloudStatus(state: {
  signedIn: boolean;
  loading: boolean;
  failed: boolean;
  hasBackup: boolean;
}): CloudStatus {
  if (!state.signedIn) return "guest";
  if (state.hasBackup) return "protected";
  if (state.loading) return "checking";
  return state.failed ? "unknown" : "none";
}
