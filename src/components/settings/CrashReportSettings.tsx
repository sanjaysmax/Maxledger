import { useEffect, useState } from "react";
import { Bug } from "lucide-react";
import SettingsSwitch from "../shared/SettingsSwitch";
import {
  crashReportingAvailable,
  isCrashReportingEnabled,
  setCrashReportingEnabled
} from "../../services/app/crashReporting";

/** Lets the person turn crash reports on or off. Shown in the installed app only. */
export default function CrashReportSettings() {
  const [on, setOn] = useState<boolean | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void isCrashReportingEnabled()
      .then(setOn)
      .catch(failure => console.error("Reading crash report setting failed:", failure));
  }, []);

  if (!crashReportingAvailable() || on === null) return null;

  async function toggle() {
    const next = !on;
    setBusy(true);
    setError("");
    setOn(next);

    try {
      await setCrashReportingEnabled(next);
    } catch (failure) {
      console.error("Saving crash report setting failed:", failure);
      setOn(!next);
      setError("Could not save this setting. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="settings-row settings-row-block">
      <div className="settings-row-line">
        <span className="settings-row-icon">
          <Bug size={18} strokeWidth={1.5} />
        </span>
        <span className="settings-row-body">
          <strong id="crash-reports-title">Crash reports</strong>
          <span>
            Send a short error note if the app crashes, so problems can be fixed. It never
            includes your entries, amounts or email.
          </span>
        </span>
        <SettingsSwitch
          labelId="crash-reports-title"
          checked={on}
          disabled={busy}
          onToggle={() => void toggle()}
        />
      </div>

      {error && (
        <p className="st9-row-error" role="alert">
          {error}
        </p>
      )}
    </li>
  );
}
