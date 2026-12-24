import { useEffect, useState } from "react";
import { Clock3, Cloud, ShieldCheck } from "lucide-react";
import AppLockSettings from "./AppLockSettings";
import CrashReportSettings from "./CrashReportSettings";
import { signedInUser } from "../../services/cloud/account";
import {
  REMINDER_AFTER_DAYS,
  getLastBackupAt
} from "../../services/saving/backupReminder";
import { describeLastBackup, type BackupAge } from "../../services/app/settingsInfo";

/** What protects the data, in plain words. Includes the PIN app lock. */
export default function SecuritySettings() {
  const user = signedInUser();
  const [backupAge, setBackupAge] = useState<BackupAge | null>(null);

  useEffect(() => {
    let active = true;

    getLastBackupAt()
      .then(lastAt => {
        if (active) {
          setBackupAge(describeLastBackup(lastAt, Date.now(), REMINDER_AFTER_DAYS));
        }
      })
      .catch(() => {
        if (active) setBackupAge(describeLastBackup(null, Date.now()));
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="settings-card" aria-labelledby="settings-security-title">
      <span className="backup-kicker">Security</span>
      <h3 id="settings-security-title">How your data is protected</h3>

      <ul className="settings-rows">
        <li className="settings-row">
          <span className="settings-row-icon">
            <ShieldCheck size={18} strokeWidth={1.5} />
          </span>
          <span className="settings-row-body">
            <strong>Sign-in</strong>
            <span>
              {user
                ? `Google${user.email ? ` · ${user.email}` : ""}`
                : "Guest mode. You are not signed in."}
            </span>
          </span>
          {user?.emailVerified && <span className="settings-badge good">Verified</span>}
        </li>

        <li className="settings-row">
          <span className="settings-row-icon">
            <Cloud size={18} strokeWidth={1.5} />
          </span>
          <span className="settings-row-body">
            <strong>Where your data lives</strong>
            <span>
              {user
                ? "On this phone and in your cloud account. It is private to your sign-in."
                : "On this device only. Sign in from the Account tab to turn on cloud backup."}
            </span>
          </span>
        </li>

        <li className="settings-row">
          <span className="settings-row-icon">
            <Clock3 size={18} strokeWidth={1.5} />
          </span>
          <span className="settings-row-body">
            <strong>Last manual backup</strong>
            <span>{backupAge ? backupAge.text : "Checking…"}</span>
          </span>
          {backupAge && backupAge.tone === "warn" && (
            <span className="settings-badge warn">Back up soon</span>
          )}
        </li>

        <AppLockSettings />
        <CrashReportSettings />
      </ul>
    </section>
  );
}
