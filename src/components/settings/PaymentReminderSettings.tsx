import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import SettingsSwitch from "../shared/SettingsSwitch";
import type { PendingPayment, RecurringEntry } from "../../types";
import {
  disablePaymentReminders,
  enablePaymentReminders,
  isPaymentRemindersEnabled,
  paymentRemindersAvailable
} from "../../services/reminders/paymentReminders";

interface Props {
  payments: PendingPayment[];
  /** Needed so turning payment reminders on or off keeps recurring reminders in step. */
  recurring?: RecurringEntry[];
}

/** Turns phone reminders for due and overdue payments on or off. Installed app only. */
export default function PaymentReminderSettings({ payments, recurring = [] }: Props) {
  const [on, setOn] = useState<boolean | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;

    void isPaymentRemindersEnabled()
      .then(value => {
        if (active) setOn(value);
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
    if (busy || on === null) return;

    setBusy(true);
    setMessage("");

    try {
      if (on) {
        await disablePaymentReminders(payments, recurring);
        setOn(false);
        return;
      }

      const result = await enablePaymentReminders(payments, recurring);

      if (result === "enabled") {
        setOn(true);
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

  if (!paymentRemindersAvailable()) return null;

  return (
    <li className="settings-row settings-row-block">
      <div className="settings-row-line">
        <span className="settings-row-icon">
          <BellRing size={18} strokeWidth={1.5} />
        </span>
        <span className="settings-row-body">
          <strong id="reminder-payment">Due and overdue payments</strong>
          <span>On the due date, and again the next morning if still unpaid.</span>
        </span>
        <SettingsSwitch
          labelId="reminder-payment"
          checked={on ?? false}
          disabled={busy || on === null}
          onToggle={() => void toggle()}
        />
      </div>

      {message && (
        <p className="st9-row-error" role="alert">
          {message}
        </p>
      )}
    </li>
  );
}
