import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { saveRescueCopy } from "../services/rescue";

/**
 * Shown instead of the app when the saved ledger is on this device but cannot
 * be read. The app does not start and does not save anything, so the stored
 * ledger stays exactly as it is until the data has been rescued.
 */
export default function DataUnreadable() {
  const [rescue, setRescue] = useState<"idle" | "saving" | "saved" | "failed">(
    "idle"
  );

  async function saveCopy() {
    setRescue("saving");
    setRescue((await saveRescueCopy()) ? "saved" : "failed");
  }

  return (
    <main className="error-screen error-screen-app" role="alert">
      <div className="error-screen-icon" aria-hidden="true">
        <AlertTriangle />
      </div>

      <h2>Your ledger could not be opened</h2>

      <p>
        Your saved data is still on this phone and has not been changed. Save a
        copy first, then restart the app.
      </p>

      <div className="error-screen-actions">
        <button
          type="button"
          className="submit-button"
          onClick={saveCopy}
          disabled={rescue === "saving"}
        >
          {rescue === "saving" ? "Saving…" : "Save a copy of my data"}
        </button>

        <button
          type="button"
          className="cancel-button"
          onClick={() => window.location.reload()}
        >
          Restart the app
        </button>
      </div>

      {rescue === "saved" && (
        <p className="error-screen-note">
          Copy saved. You can load it later from Backups, Restore from file.
        </p>
      )}

      {rescue === "failed" && (
        <p className="error-screen-note">
          Could not save a copy. Please try again.
        </p>
      )}
    </main>
  );
}
