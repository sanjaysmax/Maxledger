import { useEffect, useState } from "react";
import { Repeat } from "lucide-react";
import SettingsSwitch from "../shared/SettingsSwitch";
import type { PendingPayment, RecurringEntry } from "../../types";
import type { DaysBefore } from "../../services/planner/recurringReminders";
import {
  disableRecurringReminders,
  enableRecurringReminders,
  getRecurringReminderPrefs,
  paymentRemindersAvailable,
  setRecurringDaysBefore,
  type RecurringReminderPrefs
} from "../../services/reminders/paymentReminders";

interface Props {
  recurring: RecurringEntry[];
  payments: PendingPayment[];
}

/** Phone reminders for recurring entries: on or off, and how early to warn. Installed app only. */
export default function RecurringReminderSettings({ recurring, payments }: Props) {
  const [prefs, setPrefs] = useState<RecurringReminderPrefs | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;

    void getRecurringReminderPrefs()
      .then(value => {
        if (active) setPrefs(value);
      })
      .catch(failure => {
        console.error("Reading a reminder setting failed:", failure);
        if (active)
          setMessage("Could not read this setting. Reopen Settings to try again.");
      });

    return () => {
      active = false;
    };
  }, []);

  async function toggle() {
    if (busy || prefs === null) return;

    setBusy(true);
    setMessage("");

    try {
      if (prefs.enabled) {
        await disableRecurringReminders(recurring, payments);
        setPrefs({ ...prefs, enabled: false });
        return;
      }

      const result = await enableRecurringReminders(
        recurring,
        payments,
        prefs.daysBefore
      );

      if (result === "enabled") {
        setPrefs({ ...prefs, enabled: true });
      } else if (result === "denied") {
        setMessage(
          "Notifications are blocked for MaxLedger. Allow them in your phone's app settings, then try again."
        );
      } else {
        setMessage("Reminders are not available on this device.");
      }
    } catch (failure) {
      console.error("Changing a reminder failed:", failure);
      setMessage("Could not change this reminder. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function changeDays(value: string) {
    if (busy || prefs === null) return;

    const daysBefore: DaysBefore = value === "0" ? 0 : value === "3" ? 3 : 1;

    setBusy(true);
    setMessage("");
    setPrefs({ ...prefs, daysBefore });

    try {
      await setRecurringDaysBefore(daysBefore, recurring, payments);
    } catch (failure) {
      console.error("Changing the reminder day failed:", failure);
      setPrefs(prefs);
      setMessage("Could not change this reminder. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!paymentRemindersAvailable()) return null;

  return (
    <li className="settings-row settings-row-block">
      <div className="settings-row-line">
        <span className="settings-row-icon">
          <Repeat size={18} strokeWidth={1.5} />
        </span>
        <span className="settings-row-body">
          <strong id="reminder-recurring">Due and waiting entries</strong>
          <span>
            On the due date, and the next morning if still waiting. Automatic entries are
            added when you open the app.
          </span>
        </span>
        <SettingsSwitch
          labelId="reminder-recurring"
          checked={prefs?.enabled ?? false}
          disabled={busy || prefs === null}
          onToggle={() => void toggle()}
        />
      </div>

      {prefs?.enabled && (
        <div className="app-lock-form">
          <label htmlFor="rec-reminder-days">Also remind me</label>
          <select
            id="rec-reminder-days"
            className="rec-reminder-select"
            disabled={busy}
            value={String(prefs.daysBefore)}
            onChange={event => void changeDays(event.target.value)}
          >
            <option value="0">Only on the due date</option>
            <option value="1">1 day before</option>
            <option value="3">3 days before</option>
          </select>
        </div>
      )}

      {message && (
        <p className="st9-row-error" role="alert">
          {message}
        </p>
      )}
    </li>
  );
}
