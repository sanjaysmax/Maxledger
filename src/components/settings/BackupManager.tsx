import type { AppData } from "../../types";
import {
  Cloud,
  CloudDownload,
  RefreshCw,
  ShieldCheck,
  Clock3,
  Database,
  HardDrive,
  CheckCircle2,
  FileSpreadsheet,
  Download,
  Upload
} from "lucide-react";
import Skeleton from "../shared/Skeleton";
import { toDateValue, useCloudBackups } from "../../hooks/settings/useCloudBackups";
import { formatDateTime12 } from "../../services/money/format";
import { describeCloudStatus, type CloudStatus } from "../../services/app/settingsInfo";

type Props = {
  currentData: AppData;
  onRestore: (data: AppData) => void;
  onExportExcel?: () => void;
  /** Download a backup file to this device. */
  onBackupFile?: () => void;
  /** Pick a backup file from this device and restore it. */
  onRestoreFile?: () => void;
};

function formatBackupDate(value: unknown) {
  const date = toDateValue(value);

  if (!date || Number.isNaN(date.getTime())) return "Date unavailable";

  return formatDateTime12(date);
}

const CLOUD_BADGE: Record<CloudStatus, string> = {
  guest: "This device only",
  checking: "Checking…",
  protected: "Cloud protected",
  unknown: "Cloud not checked",
  none: "Not backed up yet"
};

export default function BackupManager({
  currentData,
  onRestore,
  onExportExcel,
  onBackupFile,
  onRestoreFile
}: Props) {
  const {
    signedIn,
    backups,
    loading,
    busy,
    message,
    messageError,
    loadFailed,
    createBackup,
    restore,
    reload
  } = useCloudBackups(currentData, onRestore);
  const transactionCount = currentData.transactions.length;
  const pendingCount = currentData.pendingPayments.length;

  // Newest restore point, for the status line. Display only.
  const newestBackup = backups.reduce<Date | null>((best, item) => {
    const date = toDateValue(item.createdAt);
    if (!date || Number.isNaN(date.getTime())) return best;
    return !best || date > best ? date : best;
  }, null);

  const status = describeCloudStatus({
    signedIn,
    loading,
    failed: loadFailed,
    hasBackup: backups.length > 0
  });
  // A failed first load: we do not know the history, so never call it empty.
  const historyUnknown = loadFailed && backups.length === 0;

  return (
    <section className="backup-manager backup-redesign">
      <div className="backup-hero">
        <div className="backup-hero-top">
          <div className="backup-hero-icon">
            <Cloud size={18} strokeWidth={1.5} />
          </div>
          <span className="backup-secure">
            <ShieldCheck size={18} strokeWidth={1.5} /> {CLOUD_BADGE[status]}
          </span>
        </div>

        <span className="backup-kicker">Data & security</span>
        <h2>{signedIn ? "Your data, backed up." : "Keep a copy of your data."}</h2>
        <p className="bk9-status">
          {status === "guest"
            ? "Cloud backup is off in guest mode"
            : loading
              ? "Checking your cloud backups…"
              : newestBackup
                ? `Last cloud backup: ${formatDateTime12(newestBackup)}`
                : historyUnknown
                  ? "Could not check your cloud backups"
                  : "No cloud backup yet"}
        </p>
        <p>
          {signedIn
            ? "Keep your ledger safe with automatic snapshots and manual backups whenever you need them."
            : "Save a backup file below, or sign in from the Account tab to turn on cloud backup."}
        </p>

        {signedIn && (
          <button
            className="backup-create-button"
            onClick={() => void createBackup()}
            disabled={busy}
          >
            <CloudDownload size={18} strokeWidth={1.5} />
            {busy ? "Please wait…" : "Create manual backup"}
          </button>
        )}

        {(onExportExcel || onBackupFile || onRestoreFile) && (
          <details className="bk9-more" open={!signedIn}>
            <summary>{signedIn ? "More ways to back up" : "Backup file options"}</summary>

            {onExportExcel && (
              <button
                type="button"
                className="backup-create-button backup-excel-button"
                onClick={onExportExcel}
              >
                <FileSpreadsheet size={18} strokeWidth={1.5} />
                Export all data to Excel
              </button>
            )}

            {(onBackupFile || onRestoreFile) && (
              <div className="backup-file-actions">
                {onBackupFile && (
                  <button
                    type="button"
                    className="backup-create-button backup-excel-button"
                    onClick={onBackupFile}
                  >
                    <Download size={18} strokeWidth={1.5} />
                    Backup data
                  </button>
                )}
                {onRestoreFile && (
                  <button
                    type="button"
                    className="backup-create-button backup-excel-button"
                    onClick={onRestoreFile}
                  >
                    <Upload size={18} strokeWidth={1.5} />
                    Restore backup
                  </button>
                )}
              </div>
            )}
          </details>
        )}
      </div>

      <div className={`backup-stats${signedIn ? "" : " bk9-local"}`}>
        <div className="backup-stat">
          <Database size={18} strokeWidth={1.5} />
          <strong>{transactionCount}</strong>
          <span>Transactions</span>
        </div>
        <div className="backup-stat">
          <Clock3 size={18} strokeWidth={1.5} />
          <strong>{pendingCount}</strong>
          <span>Payment records</span>
        </div>
        {signedIn && (
          <div className="backup-stat">
            <HardDrive size={18} strokeWidth={1.5} />
            <strong>{loading || historyUnknown ? "—" : backups.length}</strong>
            <span>Cloud backups</span>
          </div>
        )}
      </div>

      {loadFailed && (
        <div className="backup-message error" role="alert">
          Could not load cloud backups. Check your connection and try again.
        </div>
      )}

      {message && (
        <div
          className={`backup-message ${messageError ? "error" : "success"}`}
          role={messageError ? "alert" : "status"}
        >
          {!messageError && <CheckCircle2 size={18} strokeWidth={1.5} />}
          {message}
        </div>
      )}

      {signedIn && (
        <>
          <div className="backup-list-heading">
            <div>
              <span className="backup-kicker">History</span>
              <h3>Backup history</h3>
              <p>Your recent cloud restore points.</p>
            </div>
            <button
              className="backup-refresh-button"
              onClick={reload}
              disabled={loading || busy}
            >
              <RefreshCw size={18} strokeWidth={1.5} /> Refresh
            </button>
          </div>

          {loading ? (
            <Skeleton rows={3} label="Loading backup history" />
          ) : backups.length === 0 ? (
            <div className="backup-empty">
              <div className="backup-empty-icon">
                <Cloud size={18} strokeWidth={1.5} />
              </div>
              <strong>{historyUnknown ? "History unavailable" : "No backups yet"}</strong>
              <p>
                {historyUnknown
                  ? "Check your connection, then tap Refresh."
                  : "Your cloud restore points will appear here after the first backup."}
              </p>
            </div>
          ) : (
            <div className="backup-list">
              {backups.map(backup => {
                const automatic = backup.kind === "automatic";
                const beforeRestore = backup.kind === "pre_restore";
                const kindTitle = automatic
                  ? "Automatic backup"
                  : beforeRestore
                    ? "Before a restore"
                    : "Manual backup";
                const kindTag = automatic ? "Auto" : beforeRestore ? "Safety" : "Manual";

                return (
                  <article className="backup-item" key={backup.id}>
                    <div
                      className={`backup-item-icon ${automatic ? "automatic" : "manual"}`}
                    >
                      {automatic ? (
                        <Clock3 size={18} strokeWidth={1.5} />
                      ) : (
                        <CloudDownload size={18} strokeWidth={1.5} />
                      )}
                    </div>

                    <div className="backup-item-info">
                      <div className="backup-item-title">
                        <strong>{kindTitle}</strong>
                        <span className={`backup-kind ${automatic ? "auto" : "manual"}`}>
                          {kindTag}
                        </span>
                      </div>

                      <p>{formatBackupDate(backup.createdAt)}</p>
                    </div>

                    <button
                      className="backup-restore-button"
                      aria-label={`Restore backup from ${formatBackupDate(backup.createdAt)}`}
                      onClick={() => void restore(backup)}
                      disabled={busy || !signedIn}
                    >
                      <RefreshCw size={18} strokeWidth={1.5} /> Restore
                    </button>
                  </article>
                );
              })}
            </div>
          )}

          <p className="backup-footnote">
            <ShieldCheck size={18} strokeWidth={1.5} />
            Restoring creates a safety backup of your current data first.
          </p>
        </>
      )}
    </section>
  );
}
